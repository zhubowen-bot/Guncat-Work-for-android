// 随包文本资源的读取 hook：发布说明、许可证与完整第三方声明都放在 resources/ 下，
// 由桌面 app://guncat/res/ 与 Android 静态服务的 ./resources/ 直接提供。
//
// 为什么用 fetch 而不是 import.meta.glob('?raw')：
//   · 更新日志与许可证是「随包文件」，桌面打包、Android assets 与 render-check 的
//     esbuild 冒烟都不需要额外 loader；
//   · 发布说明正文可能被 lead / 打包流程单独替换，读取最新随包文件比编进 JS 更稳。
// SSR 不执行 useEffect，因此首帧由 initialState 决定（override 时可直接给出正文）。
import { useCallback, useEffect, useState } from 'react'
import { RESOURCE_BASE } from './AgentGlyph'

/** 随包资源相对路径 → 可读取 URL（相对 resources/ 根） */
export function bundledResourceUrl(relative: string): string {
  return RESOURCE_BASE + relative.replace(/^\/+/, '')
}

export type BundledTextStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface BundledTextState {
  status: BundledTextStatus
  text: string
  error: string
}

export interface BundledTextResult extends BundledTextState {
  retry: () => void
}

/** 内部状态记住自己属于哪份资源：切换条目时首帧就能给出 loading，不会闪一下上一份正文 */
interface InternalState extends BundledTextState {
  relative: string
}

function initialState(enabled: boolean, relative: string, override?: string): InternalState {
  const wanted = enabled ? relative : ''
  if (!enabled || relative === '') {
    return { relative: wanted, status: 'idle', text: '', error: '' }
  }
  if (override !== undefined) {
    return { relative: wanted, status: 'ready', text: override, error: '' }
  }
  return { relative: wanted, status: 'loading', text: '', error: '' }
}

/**
 * 读取随包文本资源。
 * @param relative 相对 resources/ 的路径，例如 licenses/GPL-3.0.txt
 * @param enabled 当前视图是否需要读取（关闭后不发起请求）
 * @param override 覆盖正文，只用于 SSR / 预览；传入后不发请求
 */
export function useBundledText(
  relative: string,
  enabled: boolean,
  override?: string
): BundledTextResult {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<InternalState>(() => initialState(enabled, relative, override))
  const wanted = enabled ? relative : ''

  useEffect(() => {
    if (!enabled || relative === '') {
      setState({ relative: '', status: 'idle', text: '', error: '' })
      return
    }
    if (override !== undefined) {
      setState({ relative, status: 'ready', text: override, error: '' })
      return
    }
    let cancelled = false
    setState({ relative, status: 'loading', text: '', error: '' })
    fetch(bundledResourceUrl(relative))
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }
        return response.text()
      })
      .then((text) => {
        if (!cancelled) {
          setState({ relative, status: 'ready', text, error: '' })
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setState({
            relative,
            status: 'error',
            text: '',
            error: e instanceof Error ? e.message : String(e)
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [relative, enabled, override, tick])

  const retry = useCallback(() => setTick((n) => n + 1), [])
  // 资源标识对不上时按目标资源给一帧安全状态（旧正文 / 旧错误一律不外泄）
  if (state.relative !== wanted) {
    if (!enabled || relative === '') {
      return { status: 'idle', text: '', error: '', retry }
    }
    if (override !== undefined) {
      return { status: 'ready', text: override, error: '', retry }
    }
    return { status: 'loading', text: '', error: '', retry }
  }
  return { status: state.status, text: state.text, error: state.error, retry }
}
