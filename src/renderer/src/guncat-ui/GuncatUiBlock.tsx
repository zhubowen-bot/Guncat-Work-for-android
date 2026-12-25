// 交互模式的顶层渲染块。
//
// 职责边界：
//   - 解析界面程序（GuncatUiLang.parse）
//   - 持有 $绑定值（GuncatUiState），用户改控件时重算并重渲染
//   - 把 $绑定值以尾标记写回消息（持久化，滚动/重启后仍在）
//   - 把回传动作交给上层发给模型
//
// 对应鸿蒙版 views/GuncatUiView.ets 的组件外壳部分。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GuncatUiLang, UiProgram, UiElement } from '@core/common/GuncatUiLang'
import { GuncatUiState, GuncatUiTrailer } from '@core/common/GuncatUiRuntime'
import { GuncatUiParts } from '@core/common/GuncatUiParts'
import { renderNode, SummaryCard, type RenderCtx } from './nodes'

import './guncat-ui.css'

export interface GuncatUiBlockProps {
  /** 消息正文（含可能的 guncat-ui 围栏与状态尾标记） */
  content: string
  /** 该条消息是否允许交互（只有最新一轮可交互，历史置灰） */
  interactive: boolean
  /** 把回传文案发给模型 */
  onSend(text: string): void
  /** 绑定值变化（用于把状态写回消息） */
  onStateChange?(stateJson: string): void
}

/** 外部链接交给主进程用系统浏览器打开（见 main/window.ts 的 setWindowOpenHandler） */
function openExternal(url: string): void {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    window.open(url, '_blank', 'noopener')
  }
}

export function GuncatUiBlock({ content, interactive, onSend, onStateChange }: GuncatUiBlockProps) {
  // 拆出纯文本与界面程序片段（GuncatUiParts 是移植过来的纯逻辑，浏览器里可直接跑）
  const parts = useMemo(() => GuncatUiParts.build(content, true), [content])

  const uiSegs = useMemo(
    () => parts.segments.filter((s) => s.type === 'ui'),
    [parts]
  )

  if (uiSegs.length === 0) {
    return null
  }

  return (
    <>
      {uiSegs.map((seg, i) => (
        <GuncatUiSegment
          key={`${seg.renderKey}-${i}`}
          source={seg.raw}
          title={seg.title}
          stateJson={seg.stateJson !== '' ? seg.stateJson : parts.stateJson}
          complete={seg.complete}
          truncated={seg.truncated}
          plainText={parts.textOnly}
          interactive={interactive}
          onSend={onSend}
          onStateChange={onStateChange}
        />
      ))}
    </>
  )
}

interface SegmentProps {
  source: string
  title: string
  stateJson: string
  complete: boolean
  truncated: boolean
  plainText?: string
  interactive: boolean
  onSend(text: string): void
  onStateChange?(stateJson: string): void
}

function GuncatUiSegment({
  source,
  title,
  stateJson,
  complete,
  truncated,
  plainText = '',
  interactive,
  onSend,
  onStateChange
}: SegmentProps) {
  const program: UiProgram = useMemo(() => GuncatUiLang.parse(source), [source])

  // 恢复上次的绑定值（尾标记里带着），否则用程序里的默认值
  const saved = useMemo(() => GuncatUiState.fromJson(stateJson), [stateJson])
  const state: GuncatUiState = useMemo(() => GuncatUiState.of(program, saved), [program, saved])

  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  // 绑定值变化时把状态写回消息（去抖，避免拖动滑块时刷屏）。
  //
  // 只在**用户真的动过控件**（tick > 0）时写回：此前这个 effect 在挂载时也会跑一次，
  // 而流式生成时每次内容更新都会重建 program/state、反复排一个 400ms 的写回定时器。
  // 定时器拿到的是旧一帧的正文，若它恰好落在生成结束之后，就会用较短的正文覆盖完整消息
  //（表现就是卡片文字/副标题少了后半截）。现在它只跟 tick 走，内容更新不再触发写回。
  const timerRef = useRef<number | null>(null)
  useEffect(() => {
    if (onStateChange === undefined || tick === 0) {
      return
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }
    timerRef.current = window.setTimeout(() => {
      onStateChange(JSON.stringify(state.values))
    }, 400)
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
    // 只认用户操作：state 会随流式内容重建，不能把它放进依赖里反复触发写回
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])

  // 用当前绑定值重新物化：表达式里的 $变量要按新值重算
  const root: UiElement | null = useMemo(
    () => GuncatUiLang.render(program, state.values),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [program, state, tick]
  )

  // ===== 一句话总结 =====
  // 显式 Summary(模型按提示词写在 root Card 末尾) → 从原位移到卡片流末尾统一渲染, 原位置不重复;
  // 模型漏写时在完成 / 输出被截断后从正文首段、提示条、标题或普通文本摘一句兜底(不编造内容)。
  // 流式中尚未完成且未截断的阶段不渲染兜底, 避免把半句话当成总结; 若 Summary 已生成则可提前展示。
  const explicitSummary = useMemo(() => GuncatUiParts.explicitSummary(root), [root])
  const summaryText = useMemo(() => {
    if (explicitSummary !== '') {
      return explicitSummary
    }
    if (complete || truncated) {
      return GuncatUiParts.fallbackSummary(root, plainText)
    }
    return ''
  }, [explicitSummary, complete, truncated, root, plainText])

  const ctx: RenderCtx = useMemo(
    () => ({
      state,
      refresh,
      send: onSend,
      openUrl: openExternal,
      // 原版 interactive() = complete && !locked：程序没写完之前控件同样不可用，
      // 但不可用只体现为「控件自身的禁用态」，整块不蒙灰。
      stale: !interactive || !complete
    }),
    [state, refresh, onSend, interactive, complete]
  )

  if (root === null) {
    return (
      <div className="gui">
        {program.errors.length > 0 ? (
          <div className="gui__diag">{program.errors.join('\n')}</div>
        ) : (
          <div className="gui-empty">界面程序为空</div>
        )}
      </div>
    )
  }

  return (
    // 注意：这里**不给整块界面蒙灰、也不挂「历史界面（只读）」横幅**。
    // 原版 GuncatUiView 只有一个 `locked` 语义（interactive() = complete && !locked），
    // 它做的仅仅是 `.enabled(false)` 与个别控件自身的 0.5 透明度；
    // 整块 0.62 透明 + 只读横幅是桌面端自己加的，用户看到的是
    // 「还没生成完就蒙了一层灰、下一条消息一出来上一条立刻变灰」——纯属多余。
    <div className="gui">
      {/* 唯一的脚注：输出被截断、界面没写完（原版 '界面未写完，以上为已生成的部分'） */}
      {truncated ? (
        <div className="gui__banner">
          <span>界面未写完，以上为已生成的部分</span>
          {title !== '' ? <span>· {title}</span> : null}
        </div>
      ) : null}

      {renderNode(root, ctx, 'root')}

      {/* 卡片流末尾统一的一句话总结卡片 */}
      {summaryText !== '' ? <SummaryCard text={summaryText} /> : null}

      {program.errors.length > 0 ? (
        <div className="gui__diag">诊断：{program.errors.join('；')}</div>
      ) : null}
    </div>
  )
}

/** 生成带状态尾标记的正文（回写消息时使用） */
export function appendState(content: string, stateJson: string): string {
  return GuncatUiTrailer.append(content, stateJson)
}
