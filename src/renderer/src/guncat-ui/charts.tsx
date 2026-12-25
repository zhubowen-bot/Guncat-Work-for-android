// 交互模式图表：8 种图表全部用 SVG 绘制。
//
// 几何计算复用从鸿蒙版移植过来的 GuncatUiPaint（纯逻辑，含比例尺、路径生成、
// 调色板、数值格式化），所以两种形态的数据表现是一致的；
// 只有"画"这一步换成了 SVG。
import { useEffect, useRef, useState } from 'react'
import { UiChartGeom, UiBox, UiScale, UiPoint, UiPalette, UiNum, UiPieLayout } from '@core/common/GuncatUiPaint'

export interface SeriesData {
  category: string
  values: number[]
}

/** 量测容器宽度：让 SVG 用真实像素坐标系绘制，文字不会被 viewBox 缩放拉变形 */
function useWidth(fallback: number): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (el === null) {
      return
    }
    const update = (): void => {
      const w = el.clientWidth
      if (w > 0) {
        setWidth(w)
      }
    }
    update()
    if (typeof ResizeObserver === 'undefined') {
      return
    }
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  if (items.length <= 1) {
    return null
  }
  return (
    <div className="gui-chart__legend">
      {items.map((it) => (
        <span className="gui-chart__legend-item" key={it.label}>
          <span className="gui-chart__swatch" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  )
}

function AxisLabels({ labels }: { labels: string[] }) {
  if (labels.length === 0) {
    return null
  }
  const first = labels[0]
  const last = labels[labels.length - 1]
  return (
    <div className="gui-chart__labels">
      <span>{first}</span>
      {labels.length > 2 ? <span>{labels[Math.floor(labels.length / 2)]}</span> : null}
      {labels.length > 1 ? <span>{last}</span> : null}
    </div>
  )
}

function Grid({ scale, box }: { scale: UiScale; box: UiBox }) {
  return (
    <g>
      {UiChartGeom.gridPaths(scale, 4, box).map((d, i) => (
        <path key={i} d={d} stroke={UiPalette.GRID} strokeWidth={1} fill="none" />
      ))}
    </g>
  )
}

function allValues(series: SeriesData[]): number[] {
  const out: number[] = []
  for (const s of series) {
    for (const v of s.values) {
      out.push(v)
    }
  }
  return out
}

// ===== 柱状图 =====

export function BarChartView({
  labels,
  series,
  variant,
  height = 200
}: {
  labels: string[]
  series: SeriesData[]
  variant?: string
  height?: number
}) {
  const [ref, width] = useWidth(480)
  if (series.length === 0 || labels.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  const box = UiBox.of(width, height)
  const stacked = variant === 'stacked'
  const scale = UiScale.of(allValues(series))
  const totals: number[] = labels.map((_, i) =>
    series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0)
  )
  const stackScale = stacked ? UiScale.of(totals) : scale
  const gridScale = stacked ? stackScale : scale
  const count = labels.length
  // 组间缝: 类别越少留越宽, 类别多时收窄但永远不为 0; 组内多系列留 4px。
  const gap = count <= 3 ? 14 : count <= 6 ? 10 : 6
  const inner = box.innerW()
  const groupW = Math.max(8, (inner - gap * (count - 1)) / count)
  const barGap = series.length > 1 ? 4 : 0
  const baseY = box.baseY()
  const plotH = box.innerH()
  // 柱子宽度单独封顶并居中: 类别少时不再铺满整组黏成一大片。
  const groupBarW = Math.min(32, Math.max(2, groupW))
  const sideBySideW = Math.min(32, Math.max(2, (groupW - barGap * (series.length - 1)) / series.length))
  const sideBySideSpan = sideBySideW * series.length + barGap * (series.length - 1)

  return (
    <div className="gui-chart gui-bar" ref={ref}>
      <svg width={width} height={height}>
        <Grid scale={gridScale} box={box} />
        {/* 基线: 柱底一条浅线, 柱子不再悬空或与相邻类别混在一起 */}
        <line x1={box.padL} y1={baseY} x2={box.w - box.padR} y2={baseY} stroke={UiPalette.GRID} strokeWidth={1} />
        {labels.map((_, li) => {
          const gx = box.padL + li * (groupW + gap)
          if (stacked) {
            const x = gx + (groupW - groupBarW) / 2
            let stackTop = baseY
            return (
              <g key={li}>
                {series.map((s, si) => {
                  const value = s.values[li] ?? 0
                  const h = Math.max(0, (value / Math.max(stackScale.max, 1e-9)) * plotH)
                  const y = stackTop - h
                  stackTop = y
                  return (
                    <rect key={si} x={x} y={y} width={groupBarW} height={h} fill={UiPalette.series(si)} rx={2}>
                      <title>{`${s.category} · ${labels[li]}: ${UiNum.value(value)}`}</title>
                    </rect>
                  )
                })}
              </g>
            )
          }
          const startX = gx + (groupW - sideBySideSpan) / 2
          return (
            <g key={li}>
              {series.map((s, si) => {
                const value = s.values[li] ?? 0
                const h = Math.max(0, (value / Math.max(scale.max, 1e-9)) * plotH)
                const x = startX + si * (sideBySideW + barGap)
                return (
                  <rect key={si} x={x} y={baseY - h} width={sideBySideW} height={h} fill={UiPalette.series(si)} rx={2}>
                    <title>{`${s.category} · ${labels[li]}: ${UiNum.value(value)}`}</title>
                  </rect>
                )
              })}
            </g>
          )
        })}
      </svg>
      {/* 类别标签单独一行, 与柱组等宽对齐; 长名称换行完整显示, 不再省略号截断 */}
      <div className="gui-bar__labels" style={{ gap, paddingLeft: box.padL, paddingRight: box.padR }}>
        {labels.map((label, i) => (
          <span key={i}>{label}</span>
        ))}
      </div>
      <Legend items={series.map((s, i) => ({ label: s.category, color: UiPalette.series(i) }))} />
    </div>
  )
}

// ===== 折线 / 面积 =====

export function LineChartView({
  labels,
  series,
  variant,
  area = false,
  height = 200
}: {
  labels: string[]
  series: SeriesData[]
  variant?: string
  area?: boolean
  height?: number
}) {
  const [ref, width] = useWidth(480)
  if (series.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  const box = UiBox.of(width, height)
  const scale = UiScale.of(allValues(series))
  const lineVariant = variant ?? 'linear'

  return (
    <div className="gui-chart" ref={ref}>
      <svg width={width} height={height}>
        <Grid scale={scale} box={box} />
        {series.map((s, si) => {
          const color = UiPalette.series(si)
          const d = area
            ? UiChartGeom.areaPath(s.values, scale, lineVariant, box)
            : UiChartGeom.linePath(s.values, scale, lineVariant, false, box)
          const dots: UiPoint[] = UiChartGeom.points(s.values, scale, box)
          return (
            <g key={si}>
              <path
                d={d}
                fill={area ? color : 'none'}
                fillOpacity={area ? 0.16 : 0}
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {dots.map((p, pi) => (
                <circle key={pi} cx={p.x} cy={p.y} r={2.6} fill={color}>
                  <title>{`${s.category} · ${labels[pi] ?? pi}: ${UiNum.value(s.values[pi] ?? 0)}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
      </svg>
      <Legend items={series.map((s, i) => ({ label: s.category, color: UiPalette.series(i) }))} />
      <AxisLabels labels={labels} />
    </div>
  )
}

// ===== 横向条形图 =====

export function HorizontalBarChartView({
  labels,
  series
}: {
  labels: string[]
  series: SeriesData[]
}) {
  if (series.length === 0 || labels.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  const max = Math.max(...allValues(series).map((v) => Math.abs(v)), 1e-9)
  const primary = series[0]
  const multi = series.length > 1

  return (
    <div className="gui-chart gui-hbar">
      <div className="gui-hbar__rows">
        {labels.map((label, i) => {
          const value = primary.values[i] ?? 0
          const pct = (Math.abs(value) / max) * 100
          return (
            <div className="gui-hbar__row" key={i}>
              <div className="gui-hbar__head">
                <span className="gui-hbar__label">{label}</span>
                <span className="gui-hbar__value">
                  {multi ? series.map((s) => UiNum.value(s.values[i] ?? 0)).join(' / ') : UiNum.value(value)}
                </span>
              </div>
              {multi ? (
                <div className="gui-hbar__track gui-hbar__track--multi">
                  {series.map((s, si) => {
                    const v = Math.max(0, s.values[i] ?? 0)
                    return (
                      <div
                        key={si}
                        className="gui-hbar__seg"
                        style={{ flexGrow: v > 0 ? v : 0.0001, flexBasis: 0, background: UiPalette.series(si) }}
                      />
                    )
                  })}
                </div>
              ) : (
                <div className="gui-hbar__track">
                  <div className="gui-hbar__fill" style={{ width: `${pct}%`, background: UiPalette.series(0) }} />
                </div>
              )}
            </div>
          )
        })}
      </div>
      <Legend items={series.map((s, i) => ({ label: s.category, color: UiPalette.series(i) }))} />
    </div>
  )
}

// ===== 饼 / 环 =====

export function PieChartView({
  labels,
  values,
  variant,
  unit = ''
}: {
  labels: string[]
  values: number[]
  variant?: string
  unit?: string
}) {
  const [ref, width] = useWidth(320)
  if (values.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  // 环形尺寸随容器宽度自适应: 宽屏保留较大的环, 窄屏收小以便环形与图例并排。
  const size = Math.max(112, Math.min(260, Math.round(width * 0.42)))
  const cx = size / 2
  const cy = size / 2
  const outer = size / 2 - 6
  const donut = variant === 'donut' || variant === 'ring'
  const ringW = Math.max(10, Math.min(44, size * 0.17))
  const mid = size / 2 - ringW / 2 - 4
  const u = unit.trim()
  const total = values.reduce((sum, v) => sum + (v > 0 ? v : 0), 0)
  const ratios = UiChartGeom.ratios(values)
  const starts = UiChartGeom.startRatios(ratios)
  const percents = labels.map((_, i) => UiNum.percent(Math.max(0, values[i] ?? 0), total))
  const valueTexts = labels.map((_, i) => (u === '' ? '' : UiNum.value(Math.max(0, values[i] ?? 0)) + u))
  // 三种图例布局: inline(环左图例右, 数值一行) / split(环左图例右, 百分比与值分两行) / below(图例移到下方)
  const spec = UiPieLayout.decide(width, size, labels, percents, valueTexts)
  const inlineValue = spec.inlineValue
  const caption = u === '' ? '合计' : '合计（' + u + '）'

  return (
    <div className={`gui-chart gui-pie gui-pie--${spec.mode}`} ref={ref}>
      <div className="gui-pie__ring">
        <svg width={size} height={size} style={{ width: size, height: size, display: 'block', overflow: 'visible' }}>
          {ratios.map((r, i) => {
            const color = UiPalette.category(i)
            const label = labels[i] ?? `#${i + 1}`
            const value = Math.max(0, values[i] ?? 0)
            const pct = percents[i] ?? percents[0] ?? ''
            const tooltip = u === ''
              ? `${label}: ${UiNum.value(value)}（${pct}）`
              : `${label}: ${UiNum.value(value)}${u}（${pct}）`
            return donut ? (
              <path key={i} d={UiChartGeom.arcAt(cx, cy, mid, starts[i], r)} stroke={color} strokeWidth={ringW} fill="none">
                <title>{tooltip}</title>
              </path>
            ) : (
              <path key={i} d={UiChartGeom.wedgeAt(cx, cy, outer, starts[i], r)} fill={color}>
                <title>{tooltip}</title>
              </path>
            )
          })}
          {donut ? (
            <>
              <text x={cx} y={cy - (u === '' ? 0 : 4)} textAnchor="middle" dominantBaseline="middle" fontSize={16} fontWeight={600} fill="currentColor">
                {UiNum.value(total)}
              </text>
              <text x={cx} y={cy + 15} textAnchor="middle" dominantBaseline="middle" fontSize={10} style={{ fill: 'var(--text-muted)' }}>
                {caption}
              </text>
            </>
          ) : null}
        </svg>
      </div>
      <div className="gui-pie__legend">
        {labels.map((label, i) => (
          <div className="gui-pie__legend-row" key={i}>
            <span className="gui-pie__swatch" style={{ background: UiPalette.category(i) }} />
            <span className="gui-pie__name">{label}</span>
            {inlineValue ? (
              <span className="gui-pie__value">
                {valueTexts[i] === '' || valueTexts[i] === undefined
                  ? (percents[i] ?? '')
                  : `${valueTexts[i]} · ${percents[i] ?? ''}`}
              </span>
            ) : (
              <span className="gui-pie__value gui-pie__value--stack">
                <span className="gui-pie__percent">{percents[i] ?? ''}</span>
                {valueTexts[i] !== '' && valueTexts[i] !== undefined ? (
                  <span className="gui-pie__amount">{valueTexts[i]}</span>
                ) : null}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ===== 径向（半环仪表） =====

export function RadialChartView({
  labels,
  values
}: {
  labels: string[]
  values: number[]
}) {
  const [ref, width] = useWidth(320)
  if (values.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  const size = Math.min(width, 240)
  const cx = size / 2
  const cy = size / 2
  const outer = size / 2 - 10
  const total = values.reduce((a, b) => a + b, 0)
  const ratios = UiChartGeom.ratios(values)
  const starts = UiChartGeom.startRatios(ratios)

  return (
    <div className="gui-chart" ref={ref}>
      <svg width={size} height={size}>
        {ratios.map((r, i) => (
          <path
            key={i}
            d={UiChartGeom.arcAt(cx, cy, outer, starts[i], r)}
            stroke={UiPalette.category(i)}
            strokeWidth={11}
            fill="none"
          >
            <title>{`${labels[i] ?? ''}: ${UiNum.value(values[i])}`}</title>
          </path>
        ))}
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={15}
          fontWeight={600}
          fill="currentColor"
        >
          {UiNum.compact(total)}
        </text>
      </svg>
      <div className="gui-chart__legend">
        {labels.map((label, i) => (
          <span className="gui-chart__legend-item" key={i}>
            <span className="gui-chart__swatch" style={{ background: UiPalette.category(i) }} />
            {label} {UiNum.percent(values[i], total)}
          </span>
        ))}
      </div>
    </div>
  )
}

// ===== 雷达图（多维对比） =====

/**
 * 雷达图：多个维度上的一张「多边形指纹」。
 *
 * 为什么补这个：内核早就有完整几何（`UiChartGeom.radarGrid / radarSpokes / radarPoints /
 * polygonPath`，见 GuncatUiPaint），提示词里也明确把 `RadarChart` 列为「多维对比」的推荐组件
 * （`GuncatUiPrompt` 的能力对照表），但**渲染层没有它、组件库也没注册它** ——
 * 于是模型照着提示词写出来的 `RadarChart` 会被当成未知组件丢掉（`GuncatUiLang` 的校验
 * 会记一条「未知组件 RadarChart, 已忽略」），用户看到的是一块空白。
 * 上游也有这个不一致（它的 GuncatUiCharts 里有 GuncatUiRadarChart，但 GuncatUiLibrary 没注册），
 * 所以这是**有意补上的**一处：让提示词里承诺的能力真的存在。
 *
 * 归一化口径与上游一致（`GuncatUiView.seriesNorm`）：取所有序列里的**全局最大值**除之，
 * 而不是每根轴各归各的 —— 后者会让同一张图里的不同轴失去可比性。
 */
const RADAR_BOX = 220
const RADAR_CANVAS_W = 280
const RADAR_CANVAS_H = 230
const RADAR_R = 70
const RADAR_RINGS = 4
const RADAR_LABEL_W = 64
const RADAR_LABEL_H = 30
const RADAR_LABEL_GAP = 8

export function RadarChartView({
  labels,
  series
}: {
  labels: string[]
  series: SeriesData[]
}) {
  const [ref, width] = useWidth(320)
  const count = labels.length
  if (count === 0 || series.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  let max = 0
  for (const s of series) {
    for (const v of s.values) {
      if (v > max) {
        max = v
      }
    }
  }
  if (max <= 0) {
    max = 1
  }
  const norm = series.map((s) => s.values.map((v) => v / max))
  // 窄栏时整张雷达按比例缩小, 宽屏保持 280x230 画布; 维度名贴在各自顶点外侧。
  const scale = width > 0 ? Math.min(1, width / RADAR_CANVAS_W) : 1
  const offsetX = (RADAR_CANVAS_W - RADAR_BOX) / 2
  const offsetY = (RADAR_CANVAS_H - RADAR_BOX) / 2
  const boxes = UiChartGeom.radarLabelBoxes(count, RADAR_R, RADAR_BOX, RADAR_LABEL_GAP, RADAR_LABEL_W, RADAR_LABEL_H)

  return (
    <div className="gui-chart gui-radar" ref={ref}>
      <div className="gui-radar__fit" style={{ width: RADAR_CANVAS_W * scale, height: RADAR_CANVAS_H * scale }}>
        <div className="gui-radar__stage" style={{ width: RADAR_CANVAS_W, height: RADAR_CANVAS_H, transform: `scale(${scale})` }}>
          <svg
            viewBox={`0 0 ${RADAR_BOX} ${RADAR_BOX}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ position: 'absolute', left: offsetX, top: offsetY, width: RADAR_BOX, height: RADAR_BOX }}
          >
            {UiChartGeom.radarGrid(count, RADAR_R, RADAR_RINGS, RADAR_BOX).map((d, i) => (
              <path key={`ring${i}`} d={d} stroke={UiPalette.GRID} strokeWidth={1} fill="none" />
            ))}
            {UiChartGeom.radarSpokes(count, RADAR_R, RADAR_BOX).map((d, i) => (
              <path key={`spoke${i}`} d={d} stroke={UiPalette.GRID} strokeWidth={1} fill="none" />
            ))}
            {norm.map((values, si) => (
              <path
                key={`series${si}`}
                d={UiChartGeom.polygonPath(UiChartGeom.radarPoints(values, RADAR_R, RADAR_BOX))}
                stroke={UiPalette.series(si)}
                strokeWidth={2}
                fill={UiPalette.series(si)}
                fillOpacity={0.18}
              />
            ))}
          </svg>
          {boxes.map((box, i) => {
            const textAlign = box.align === 'start' ? 'left' : box.align === 'end' ? 'right' : 'center'
            const justify = box.align === 'start' ? 'flex-start' : box.align === 'end' ? 'flex-end' : 'center'
            return (
              <div
                key={`rl${i}`}
                className="gui-radar__label"
                style={{
                  left: box.x + offsetX,
                  top: box.y + offsetY,
                  width: box.w,
                  minHeight: box.h,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: justify,
                  textAlign
                }}
              >
                <span style={{ width: '100%', textAlign }}>{labels[i] ?? ''}</span>
              </div>
            )
          })}
        </div>
      </div>
      <Legend items={series.map((s, i) => ({ label: s.category, color: UiPalette.series(i) }))} />
    </div>
  )
}

// ===== 单条堆叠条 =====

export function StackedBarChartView({
  labels,
  values
}: {
  labels: string[]
  values: number[]
}) {
  if (values.length === 0) {
    return <div className="gui-empty">（无数据）</div>
  }
  const total = values.reduce((a, b) => a + b, 0)
  const ratios = UiChartGeom.ratios(values)

  return (
    <div className="gui-chart">
      <div
        style={{
          display: 'flex',
          height: 26,
          borderRadius: 7,
          overflow: 'hidden',
          background: 'var(--bg-sunken)'
        }}
      >
        {ratios.map((r, i) => (
          <div
            key={i}
            title={`${labels[i] ?? ''}: ${UiNum.value(values[i])}（${UiNum.percent(values[i], total)}）`}
            style={{ width: `${r * 100}%`, background: UiPalette.category(i) }}
          />
        ))}
      </div>
      <div className="gui-chart__legend">
        {labels.map((label, i) => (
          <span className="gui-chart__legend-item" key={i}>
            <span className="gui-chart__swatch" style={{ background: UiPalette.category(i) }} />
            {label} {UiNum.percent(values[i], total)}
          </span>
        ))}
      </div>
    </div>
  )
}
