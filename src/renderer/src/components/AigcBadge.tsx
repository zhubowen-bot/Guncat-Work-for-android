// AigcBadge: 统一的 "AI生成" 小角标（显式标识）。
//
// 仅在设置页「AI生成标识」打开时显示；样式沿用 Android 现有设计语言：
// 小号、浅灰、圆角胶囊，不抢正文。默认关闭时不渲染任何节点。
import { AigcMark } from '@core/common/AigcMark'
import { useAigcMarkEnabled } from '../aigcState'

export function AigcBadge({ className }: { className?: string }) {
  const enabled = useAigcMarkEnabled()
  if (!enabled) {
    return null
  }
  return (
    <span
      className={className === undefined ? 'aigc-badge' : `aigc-badge ${className}`}
      title={AigcMark.NOTICE}
      aria-label={AigcMark.LABEL}
    >
      {AigcMark.LABEL}
    </span>
  )
}
