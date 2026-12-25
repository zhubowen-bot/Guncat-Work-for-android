import { cpSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import pkg from './package.json'

// Android 版构建：与 Electron 渲染层共用同一套 React 界面与 core，
// 区别只在「平台适配层指向哪里」：
//   @kit.*                 → src/mobile/kit/*（浏览器实现）
//   node:fs / node:path    → memfs / path-browserify
//   shellExec              → 内置 JS Shell（没有 child_process）
//   libguncatjs.so         → Web Worker 版 run_js
const ROOT = resolve(__dirname)

// core 里有几处按**相对路径**引用平台实现（例如 CommandService 的
// `../platform/shellExec`）。路径别名只能改模块说明符，改不到相对引用，
// 因此在解析结果上再做一次重定向：这些文件一律换成 mobile 版本。
const PLATFORM_REDIRECTS: Array<[string, string]> = [
  ['/src/core/platform/shellExec.ts', '/src/mobile/platform/shellExec.ts'],
  ['/src/core/platform/kit/ImageKit.ts', '/src/mobile/kit/ImageKit.ts'],
  ['/src/core/platform/kit/PDFKit.ts', '/src/mobile/kit/PDFKit.ts'],
  ['/src/core/platform/native/libguncatjs.ts', '/src/mobile/platform/libguncatjs.ts'],
  ['/src/core/platform/native/svgRaster.ts', '/src/mobile/platform/svgRaster.ts'],
  ['/src/core/platform/kit/ArkTS.ts', '/src/mobile/kit/ArkTS.ts']
]

function mobilePlatformRedirect() {
  return {
    name: 'guncat-mobile-platform-redirect',
    enforce: 'pre' as const,
    async resolveId(source: string, importer: string | undefined, options: { [key: string]: unknown }) {
      if (importer === undefined) {
        return null
      }
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (resolved === null) {
        return null
      }
      for (const [from, to] of PLATFORM_REDIRECTS) {
        if (resolved.id.endsWith(from)) {
          return resolve(ROOT, to.substring(1))
        }
      }
      return null
    }
  }
}

// ===== PDF.js 随包数据 =====
//
// 浏览器版 PDF.js 要从同源 URL 取四组数据：
//   cmaps/          CJK 预定义 CMap（没有它，中文 PDF 的文字层抽不出来）
//   standard_fonts/ 标准 14 字体的度量（渲染 PDF 时用）
//   wasm/           JPEG2000 / JBIG2 图片解码器
//   iccs/           CMYK ICC 色彩配置
//
// 这些文件不适合经 Vite 的 import 打进 bundle（169 个 bcmap + 二进制），
// 因此构建结束时原样拷进 assets/public/pdfjs；`vite dev` 则由中间件直接
// 从 node_modules 提供同一批路径，开发态与打包态 URL 完全一致。
//
// 注意：这里**不**拷 pdf.worker.mjs。Android 端刻意走 PDF.js 的主线程
// fake worker（见 mobile/platform/pdfBackend.ts），不需要独立 worker 脚本。
const PDFJS_ROOT = resolve(ROOT, 'node_modules/pdfjs-dist')
const PDFJS_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs']
const PDFJS_OUT = resolve(ROOT, 'android/app/src/main/assets/public/pdfjs')

function pdfjsMime(file: string): string {
  switch (extname(file).toLowerCase()) {
    case '.js':
    case '.mjs':
      return 'text/javascript; charset=utf-8'
    case '.wasm':
      return 'application/wasm'
    case '.ttf':
      return 'font/ttf'
    case '.woff2':
      return 'font/woff2'
    default:
      return 'application/octet-stream'
  }
}

function pdfjsAssets(): Plugin {
  return {
    name: 'guncat-pdfjs-assets',
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const raw = (req.url ?? '').split('?')[0]
        const rel = decodeURIComponent(raw).replace(/^\/+/, '')
        const file = resolve(PDFJS_ROOT, rel)
        if (!file.startsWith(PDFJS_ROOT + sep) || !existsSync(file) || statSync(file).isDirectory()) {
          next()
          return
        }
        res.setHeader('Content-Type', pdfjsMime(file))
        res.setHeader('Cache-Control', 'no-cache')
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      mkdirSync(PDFJS_OUT, { recursive: true })
      for (const dir of PDFJS_DIRS) {
        const from = resolve(PDFJS_ROOT, dir)
        if (existsSync(from)) {
          cpSync(from, resolve(PDFJS_OUT, dir), { recursive: true })
        }
      }
    }
  }
}

// ===== 技能库二进制资源（png/docx 等）=====
//
// Android 端没有可读的安装目录，src/mobile/resources.ts 启动时要把 resources/skills/** 写进 memfs；
// 文本类用 import.meta.glob ?raw 内联，但 Vite 的 glob 不支持二进制 raw。
// 这里用一个虚拟模块在 build / dev 时读盘，把二进制文件转成 base64 映射：
//   key = 相对 resources/skills/ 的路径，value = base64。
// 这样 `vite build -c vite.mobile.config.ts` 与 `vite dev`（android-check 用构建产物）都能取到原字节。
const SKILLS_ROOT = resolve(ROOT, 'resources', 'skills')
const SKILL_BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico',
  '.docx', '.xlsx', '.pptx', '.doc', '.xls', '.ppt', '.pdf',
  '.zip', '.gz', '.tar', '.7z', '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.mp4', '.wav', '.webm', '.bin', '.wasm'
])

function listSkillBinaryFiles(): Array<[string, string]> {
  const out: Array<[string, string]> = []
  if (!existsSync(SKILLS_ROOT)) {
    return out
  }
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) {
        continue
      }
      const rel: string = prefix === '' ? entry.name : prefix + '/' + entry.name
      const full: string = resolve(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, rel)
      } else if (entry.isFile() && SKILL_BINARY_EXTS.has(extname(entry.name).toLowerCase())) {
        out.push([rel, full])
      }
    }
  }
  walk(SKILLS_ROOT, '')
  out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  return out
}

const SKILL_BINARY_VIRTUAL_ID = 'virtual:guncat-skill-binary'
const SKILL_BINARY_RESOLVED_ID = '\0' + SKILL_BINARY_VIRTUAL_ID

function skillBinaryAssets(): Plugin {
  return {
    name: 'guncat-skill-binary-assets',
    enforce: 'pre',
    resolveId(source: string) {
      if (source === SKILL_BINARY_VIRTUAL_ID) {
        return SKILL_BINARY_RESOLVED_ID
      }
      return null
    },
    load(id: string) {
      if (id !== SKILL_BINARY_RESOLVED_ID) {
        return null
      }
      const assets: Record<string, string> = {}
      for (const [rel, full] of listSkillBinaryFiles()) {
        assets[rel] = readFileSync(full).toString('base64')
      }
      return 'export default ' + JSON.stringify(assets)
    },
    // dev 模式：技能二进制被增删改时让虚拟模块失效并整页刷新（资源在启动时一次性写入 memfs）。
    // 用「二进制文件清单 + 大小 + mtime」签名判断是否真的变了：watcher.add 首次扫描会给每个
    // 已有文件发 add 事件，没有签名比较会触发几百次 full-reload。纯文本技能文件的改动由
    // Vite 对 ?raw 模块的常规 HMR 处理，不在这里刷新。
    configureServer(server) {
      const skillsRootNorm: string = SKILLS_ROOT.replace(/\\/g, '/')
      const signature = (): string =>
        listSkillBinaryFiles()
          .map(([rel, full]) => {
            const st = statSync(full)
            return rel + ':' + st.size + ':' + st.mtimeMs
          })
          .join('|')
      let lastSignature: string = signature()
      const onSkillFile = (file: string): void => {
        const normalized: string = file.replace(/\\/g, '/')
        if (!normalized.startsWith(skillsRootNorm + '/')) {
          return
        }
        const next: string = signature()
        if (next === lastSignature) {
          return
        }
        lastSignature = next
        const mod = server.moduleGraph.getModuleById(SKILL_BINARY_RESOLVED_ID)
        if (mod !== undefined) {
          server.moduleGraph.invalidateModule(mod)
        }
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.add(SKILLS_ROOT)
      server.watcher.on('add', onSkillFile)
      server.watcher.on('change', onSkillFile)
      server.watcher.on('unlink', onSkillFile)
    }
  }
}

export default defineConfig({
  root: resolve(ROOT, 'src/mobile'),
  base: './',
  publicDir: false,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __GUNCAT_RESOURCE_BASE__: JSON.stringify('./resources/'),
    global: 'globalThis'
  },
  resolve: {
    alias: [
      { find: '@core/platform/shellExec', replacement: resolve(ROOT, 'src/mobile/platform/shellExec.ts') },
      { find: /^libguncatjs\.so$/, replacement: resolve(ROOT, 'src/mobile/platform/libguncatjs.ts') },
      { find: '@kit.ImageKit', replacement: resolve(ROOT, 'src/mobile/kit/ImageKit.ts') },
      { find: '@kit.PDFKit', replacement: resolve(ROOT, 'src/mobile/kit/PDFKit.ts') },
      { find: '@kit.ArkTS', replacement: resolve(ROOT, 'src/mobile/kit/ArkTS.ts') },
      { find: '@kit.CoreFileKit', replacement: resolve(ROOT, 'src/core/platform/kit/CoreFileKit.ts') },
      { find: '@kit.NetworkKit', replacement: resolve(ROOT, 'src/core/platform/kit/NetworkKit.ts') },
      { find: '@kit.BasicServicesKit', replacement: resolve(ROOT, 'src/core/platform/kit/BasicServicesKit.ts') },
      { find: '@kit.AbilityKit', replacement: resolve(ROOT, 'src/core/platform/kit/AbilityKit.ts') },
      { find: '@kit.ArkData', replacement: resolve(ROOT, 'src/core/platform/kit/ArkData.ts') },
      { find: '@kit.PerformanceAnalysisKit', replacement: resolve(ROOT, 'src/core/platform/kit/PerformanceAnalysisKit.ts') },
      { find: /^node:fs\/promises$/, replacement: resolve(ROOT, 'src/mobile/shims/fs-promises.ts') },
      { find: /^node:fs$/, replacement: resolve(ROOT, 'src/mobile/shims/fs.ts') },
      { find: /^node:path$/, replacement: resolve(ROOT, 'src/mobile/shims/path.ts') },
      { find: /^path$/, replacement: resolve(ROOT, 'src/mobile/shims/path.ts') },
      { find: /^node:util$/, replacement: resolve(ROOT, 'src/mobile/shims/util.ts') },
      { find: '@main', replacement: resolve(ROOT, 'src/main') },
      { find: '@core', replacement: resolve(ROOT, 'src/core') },
      { find: '@ipc', replacement: resolve(ROOT, 'src/ipc') },
      { find: '@renderer', replacement: resolve(ROOT, 'src/renderer/src') }
    ]
  },
  plugins: [
    mobilePlatformRedirect(),
    pdfjsAssets(),
    skillBinaryAssets(),
    react(),
    nodePolyfills({
      include: ['events', 'stream', 'url', 'buffer', 'process', 'util'],
      globals: { Buffer: true, global: true, process: true },
      protocolImports: true
    })
  ],
  build: {
    outDir: resolve(ROOT, 'android/app/src/main/assets/public'),
    emptyOutDir: true,
    target: 'chrome110',
    sourcemap: false,
    chunkSizeWarningLimit: 4096,
    rollupOptions: {
      input: { index: resolve(ROOT, 'src/mobile/index.html') }
    }
  },
  server: {
    port: 5174,
    host: '127.0.0.1'
  }
})
