// 随包资源：agents.json、智能体提示词、技能库、插件清单、office Python 库（仅资源目录）。
//
// 桌面端从 resources/ 目录直接读盘；Android 版没有可写的安装目录读取通道，
// 因此在构建时把文本类资源以 raw 形式打进 JS，启动时写进内存文件系统。
//
// 技能库（resources/skills/**，433 个文件）与其它资源分开处理：
//   - 文本类（以 SkillRuntime.isTextFile 为准，另含 .jsonl/.mplstyle）用 import.meta.glob ?raw 内联；
//   - 二进制类（png/docx 等）import.meta.glob 不支持 raw，由 vite.mobile.config.ts 的
//     虚拟模块 virtual:guncat-skill-binary 在 build/dev 时读盘转 base64，这里解码成 Uint8Array 写入 memfs。
//     这样 ResourceManager.getRawFileContent('skills/<id>/<file>') 在 Android 也能返回二进制原字节，
//     extract_skill_assets 才能把 docx 模板 / png 素材原样释放到工作区。
//
// 图片类资源（icons/*.png、app-icon 等）不进这里：它们由构建脚本拷到 APK assets 里，
// 渲染层通过 /resources/... 直接加载。resources/python/** 的 .py 也不进 memfs：
// 它们是给内置 Termux python3 用的，由 scripts/add-python-preset.py 注入 bootstrap。
import { mkdirResource, writeResource } from './shims/fs'
import binarySkillAssets from 'virtual:guncat-skill-binary'

// 非技能资源：保持原口径（md/json/txt），排除 skills 避免与下面的技能文本重复内联。
const TEXT_FILES = import.meta.glob(['../../resources/**/*.{md,json,txt}', '!../../resources/skills/**'], {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

// 技能文本：扩展名与 SkillRuntime.isTextFile 保持一致（含 .jsonl / .mplstyle）。
const SKILL_TEXT_FILES = import.meta.glob(
  '../../resources/skills/**/*.{md,txt,py,sh,json,yaml,yml,csv,tsv,html,htm,css,js,mjs,cjs,ts,jsx,tsx,tex,xml,svg,toml,ini,cfg,sql,r,jinja,j2,jsonl,mplstyle}',
  {
    query: '?raw',
    import: 'default',
    eager: true
  }
) as Record<string, string>

const RESOURCE_PREFIX = '/guncat/resources/'

function decodeBase64(base64: string): Uint8Array {
  const binary: string = atob(base64)
  const bytes: Uint8Array = new Uint8Array(binary.length)
  for (let i: number = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function installResource(relative: string, data: string | Uint8Array): void {
  const target: string = RESOURCE_PREFIX + relative
  const parent: string = target.slice(0, target.lastIndexOf('/'))
  if (parent !== '') {
    mkdirResource(parent)
  }
  writeResource(target, data)
}

export function installBundledResources(): void {
  mkdirResource(RESOURCE_PREFIX)
  for (const key of Object.keys(TEXT_FILES)) {
    const relative: string = key.replace(/^.*?\/resources\//, '')
    installResource(relative, TEXT_FILES[key])
  }
  for (const key of Object.keys(SKILL_TEXT_FILES)) {
    const relative: string = key.replace(/^.*?\/resources\//, '')
    installResource(relative, SKILL_TEXT_FILES[key])
  }
  for (const relative of Object.keys(binarySkillAssets)) {
    // 虚拟模块的 key 相对 resources/skills/；落到 /guncat/resources/skills/<relative>
    installResource('skills/' + relative, decodeBase64(binarySkillAssets[relative]))
  }
  // 技能库目录即使为空也要存在：getRawFileList 会按目录扫描
  for (const dir of ['skills', 'plugins', 'icons']) {
    mkdirResource(RESOURCE_PREFIX + dir)
  }
}
