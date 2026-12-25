/// <reference types="vite/client" />

declare const __APP_VERSION__: string
declare const __GUNCAT_RESOURCE_BASE__: string

// 技能库二进制资源（png/docx 等）：vite.mobile.config.ts 的 guncat-skill-binary-assets 插件
// 在 build/dev 时读 resources/skills/** 生成 base64 映射（key 相对 resources/skills/）。
declare module 'virtual:guncat-skill-binary' {
  const assets: Record<string, string>
  export default assets
}

// PDF.js 的 worker 模块没有随包 .d.mts；这里只声明主线程模式用到的那一个导出。
declare module 'pdfjs-dist/legacy/build/pdf.worker.min.mjs' {
  export const WorkerMessageHandler: unknown
}
