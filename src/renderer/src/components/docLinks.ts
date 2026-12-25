// 随包文档（更新日志 / 合规说明 / 完整第三方声明）里的链接处理。
//
// Markdown 组件按通用正文渲染 <a href>，但在设置页里直接点链接会有两个问题：
//   · 桌面 Electron 没有 will-navigate 拦截，外部链接会把整个应用窗口导航走；
//   · 发布说明里的相对链接（docs/...）在 app:// 或 Android 静态服务下没有对应文件，
//     点开会停在 404 / 白页。
// 因此在文档容器上统一拦截点击：http(s) 交 window.open（桌面由 main/window.ts 的
// setWindowOpenHandler 交系统浏览器；Android WebView 走外链导航拦截 / 系统浏览器），
// 相对路径映射到本仓库 GitHub 的 main 分支在线查看；# 锚点与不支持的协议不拦截。
import type { MouseEvent } from 'react'

/** 仓库在线地址（发布说明里的 docs/... 相对链接用） */
export const DOCS_REPO_BASE: string = 'https://github.com/zhubowen-bot/Guncat-Work-for-android/blob/main/'

/** 把文档里的 href 解析成实际要打开的外链；返回空串表示不处理（交给默认行为或忽略） */
export function resolveDocHref(raw: string): string {
  const href: string = raw.trim()
  if (href === '' || href.startsWith('#')) {
    return ''
  }
  if (/^https?:\/\//i.test(href)) {
    return href
  }
  if (/^mailto:/i.test(href)) {
    return href
  }
  // 其它协议（javascript: / data: 等）一律不放行
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
    return ''
  }
  // 相对路径：发布说明里的文档链接指向仓库文件，转到 GitHub 在线查看
  return DOCS_REPO_BASE + href.replace(/^\.?\/+/, '')
}

/** 文档容器（.settings-extra-doc）的 onClick：统一接管其中的链接 */
export function handleDocLinkClick(event: MouseEvent<HTMLElement>): void {
  const target = event.target as HTMLElement | null
  const anchor: HTMLAnchorElement | null =
    target !== null && typeof target.closest === 'function'
      ? (target.closest('a') as HTMLAnchorElement | null)
      : null
  if (anchor === null) {
    return
  }
  const raw: string = anchor.getAttribute('href') ?? ''
  if (raw === '' || raw.startsWith('#')) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  const resolved: string = resolveDocHref(raw)
  if (resolved !== '') {
    window.open(resolved, '_blank', 'noopener')
  }
}
