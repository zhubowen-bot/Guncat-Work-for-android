// AI 生成标识开关（渲染层状态）
//
// 默认关闭；模块加载时从主进程设置里读一次 flags（失败静默保持关闭）。
// 设置页通过 setAigcMarkEnabled 落盘并更新运行期 AigcMark 开关；
// 界面角标（AigcBadge）与复制出口（stampPlainText / stampMarkdown）都以它为准。
import { create } from 'zustand'
import { AigcMark } from '@core/common/AigcMark'
import { Constants } from '@core/common/Constants'

interface AigcState {
  enabled: boolean
}

const useAigcStore = create<AigcState>(() => ({ enabled: false }))

/** 是否开启 AI 生成标识（订阅式；切换后相关组件自动重渲染） */
export function useAigcMarkEnabled(): boolean {
  return useAigcStore((s) => s.enabled)
}

/** 当前开关值（非 hook 场景，例如事件回调里的同步判定） */
export function isAigcMarkEnabled(): boolean {
  return useAigcStore.getState().enabled
}

/** 用户是否已经主动切换过开关：初始化是异步读盘，避免晚到的读结果覆盖刚切换的值 */
let userChanged: boolean = false

function apply(enabled: boolean): void {
  AigcMark.setEnabled(enabled)
  useAigcStore.setState({ enabled })
}

/**
 * 设置页「AI生成标识」开关：先落盘，成功后再更新渲染层状态与运行期 AigcMark 开关。
 * 落盘失败时向上抛出，状态保持不变（调用方可提示失败）。
 */
export async function setAigcMarkEnabled(enabled: boolean): Promise<void> {
  await window.guncat.settings.saveFlag(Constants.LS_KEY_AIGC_MARK_ENABLED, enabled)
  userChanged = true
  apply(enabled)
}

async function initAigcMarkState(): Promise<void> {
  try {
    const settings = await window.guncat.settings.load()
    const enabled = settings?.flags?.[Constants.LS_KEY_AIGC_MARK_ENABLED] === true
    if (!userChanged) {
      apply(enabled)
    }
  } catch {
    // 读取失败保持默认关闭
    if (!userChanged) {
      apply(false)
    }
  }
}

if (typeof window !== 'undefined') {
  void initAigcMarkState()
}
