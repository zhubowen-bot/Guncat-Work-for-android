// LegalPage: 设置 →「系统」→「合规与许可」。
//
// 只承载两类内容（与 core/common/LegalDocuments.ts 对应）：
//   · AI 生成内容标识说明；
//   · 第三方组件与许可（含随包许可证原文，可逐份展开阅读）。
// 视觉沿用 Android 设置页的浅色卡片与滑动列表语言；视图状态由 SettingsPage 持有，
// 这里只负责渲染与读取随包 licenses/ 文本（resources/licenses 由桌面 app:// 与
// Android 静态服务 ./resources/ 直接提供）。
import { useEffect, useState } from 'react'
import { Constants } from '@core/common/Constants'
import { LegalDocuments, type LegalDoc, type LegalLicense } from '@core/common/LegalDocuments'
import { useBundledText, type BundledTextResult } from './useBundledText'
import { Markdown } from './Markdown'
import { handleDocLinkClick } from './docLinks'
import {
  IconArrowLeft,
  IconBook,
  IconChevronRight,
  IconChevronUp,
  IconList,
  IconRefresh,
  IconShield,
  IconSparkle
} from '../icons'

export type LegalViewState =
  | { view: 'home' }
  | { view: 'doc'; docId: string }
  | { view: 'licenses' }
  | { view: 'notice' }

const HOME: LegalViewState = { view: 'home' }

/** 许可证条目的稳定 key：GPL-3.0 同时用于 GNU bc 与 Termux bootstrap，不能只按文件区分 */
function licenseKey(item: LegalLicense): string {
  return item.label + '|' + item.file
}

/** 当前视图的页面标题（设置页顶栏 / 移动端二级页返回后的标题用） */
export function legalTitleOf(state: LegalViewState): string {
  switch (state.view) {
    case 'doc': {
      const doc: LegalDoc | null = LegalDocuments.find(state.docId)
      return doc !== null ? doc.title : '合规与许可'
    }
    case 'licenses':
      return '开源许可证'
    case 'notice':
      return '完整第三方声明'
    case 'home':
    default:
      return '合规与许可'
  }
}

/** 返回上一级视图；null 表示已经回到合规与许可首页（再返回由 SettingsPage 决定去留） */
export function legalParentView(state: LegalViewState): LegalViewState | null {
  switch (state.view) {
    case 'doc':
    case 'licenses':
      return HOME
    case 'notice':
      return { view: 'doc', docId: 'thirdparty' }
    case 'home':
    default:
      return null
  }
}

/** 返回按钮上的说明文字 */
export function legalBackLabel(state: LegalViewState): string {
  switch (state.view) {
    case 'doc':
    case 'licenses':
      return '返回合规与许可'
    case 'notice':
      return '返回第三方组件与许可'
    default:
      return ''
  }
}

export interface LegalPageProps {
  /** 当前视图；默认首页。状态由 SettingsPage 持有（返回键与标题共用同一份） */
  view?: LegalViewState
  onNavigate?: (next: LegalViewState) => void
  /** 覆盖许可证正文，仅用于 SSR / 预览：key 为 LegalLicense.file */
  licenseTexts?: Record<string, string>
  /** 覆盖完整第三方声明正文，仅用于 SSR / 预览 */
  noticeOverride?: string
}

/** 读不到随包文本时的统一状态块（加载 / 失败 + 重试） */
function ResourceState(props: {
  state: BundledTextResult
  loadingText: string
  errorTitle: string
  file: string
}) {
  if (props.state.status === 'error') {
    return (
      <div className="settings-extra-state" role="alert">
        <strong>{props.errorTitle}</strong>
        <span>
          {props.file}
          {props.state.error !== '' ? ` · ${props.state.error}` : ''}
        </span>
        <button type="button" className="btn" onClick={props.state.retry}>
          <IconRefresh size={15} />
          重新读取
        </button>
      </div>
    )
  }
  if (props.state.status === 'ready') {
    return null
  }
  return <div className="settings-extra-state">{props.loadingText}</div>
}

export function LegalPage({
  view = HOME,
  onNavigate,
  licenseTexts,
  noticeOverride
}: LegalPageProps = {}) {
  // 当前展开的条目（用 label+file 作 key：同一份 GPL-3.0 原文挂在两个组件下）
  const [openKey, setOpenKey] = useState('')
  const openItem: LegalLicense | null =
    openKey === ''
      ? null
      : LegalDocuments.LICENSES.find((item) => licenseKey(item) === openKey) ?? null

  // 离开许可证列表时收起已展开的条目；再次进入从列表顶部开始
  useEffect(() => {
    if (view.view !== 'licenses') {
      setOpenKey('')
    }
  }, [view.view])

  // 许可证原文按需读取：同一时刻只展开一份
  const openText = useBundledText(
    openItem === null ? '' : openItem.file,
    view.view === 'licenses' && openItem !== null,
    openItem === null ? undefined : licenseTexts?.[openItem.file]
  )
  // 完整第三方声明（licenses/THIRD_PARTY_NOTICES.md）
  const notice = useBundledText(
    LegalDocuments.NOTICE_FILE,
    view.view === 'notice',
    noticeOverride
  )

  const navigate = (next: LegalViewState): void => {
    onNavigate?.(next)
  }

  const parent = legalParentView(view)
  const backRow =
    parent !== null ? (
      <button type="button" className="settings-extra-backrow" onClick={() => navigate(parent)}>
        <IconArrowLeft size={15} />
        {legalBackLabel(view)}
      </button>
    ) : null

  // ===== 首页：两类内容入口 + 许可证全文入口 =====
  if (view.view === 'home') {
    const aigc = LegalDocuments.AIGC
    const third = LegalDocuments.THIRD_PARTY
    return (
      <div className="settings-extra-page legal-page">
        <section className="settings-extra-hero">
          <span className="settings-extra-hero__icon" aria-hidden="true">
            <IconShield size={26} />
          </span>
          <div className="settings-extra-hero__text">
            <h3>合规与许可</h3>
            <p>AI 生成内容标识说明与第三方组件声明；许可证原文随应用包分发。</p>
          </div>
        </section>
        <div className="settings-extra-label">AI 与内容标识</div>
        <div className="settings-extra-card">
          <button
            type="button"
            className="settings-extra-row"
            onClick={() => navigate({ view: 'doc', docId: aigc.id })}
          >
            <span className="settings-extra-row__icon" aria-hidden="true">
              <IconSparkle size={20} />
            </span>
            <span className="settings-extra-row__text">
              <strong>{aigc.title}</strong>
              <small className="settings-extra-row__desc">{aigc.summary}</small>
            </span>
            <span className="settings-extra-row__go" aria-hidden="true">
              <IconChevronRight size={18} />
            </span>
          </button>
        </div>
        <div className="settings-extra-label">第三方组件</div>
        <div className="settings-extra-card">
          <button
            type="button"
            className="settings-extra-row"
            onClick={() => navigate({ view: 'doc', docId: third.id })}
          >
            <span className="settings-extra-row__icon" aria-hidden="true">
              <IconBook size={20} />
            </span>
            <span className="settings-extra-row__text">
              <strong>{third.title}</strong>
              <small className="settings-extra-row__desc">{third.summary}</small>
            </span>
            <span className="settings-extra-row__go" aria-hidden="true">
              <IconChevronRight size={18} />
            </span>
          </button>
          <button
            type="button"
            className="settings-extra-row"
            onClick={() => navigate({ view: 'licenses' })}
          >
            <span className="settings-extra-row__icon" aria-hidden="true">
              <IconList size={20} />
            </span>
            <span className="settings-extra-row__text">
              <strong>开源许可证全文</strong>
              <small>查看随包分发的 {LegalDocuments.LICENSES.length} 份许可证原文</small>
            </span>
            <span className="settings-extra-row__go" aria-hidden="true">
              <IconChevronRight size={18} />
            </span>
          </button>
        </div>
        <p className="settings-extra-footnote">
          更新日期 {LegalDocuments.UPDATED} · Version {Constants.APP_VERSION}
        </p>
      </div>
    )
  }

  // ===== 文档：AI 生成内容标识说明 / 第三方组件与许可 =====
  if (view.view === 'doc') {
    const doc: LegalDoc | null = LegalDocuments.find(view.docId)
    return (
      <div className="settings-extra-page legal-page">
        {backRow}
        {doc === null ? (
          <div className="settings-extra-state">
            <strong>没有找到这份文档</strong>
            <span>请返回合规与许可重新选择。</span>
            <button type="button" className="btn" onClick={() => navigate(HOME)}>
              返回合规与许可
            </button>
          </div>
        ) : (
          <>
            <section className="settings-extra-hero settings-extra-hero--doc">
              <span className="settings-extra-hero__icon" aria-hidden="true">
                {doc.id === 'aigc' ? <IconSparkle size={24} /> : <IconBook size={24} />}
              </span>
              <div className="settings-extra-hero__text">
                <h3>{doc.title}</h3>
                <p>{doc.summary}</p>
                <div className="legal-page__meta">
                  更新 {LegalDocuments.UPDATED} · Version {Constants.APP_VERSION}
                </div>
              </div>
            </section>
            <article className="settings-extra-doc-card">
              <div className="msg__body settings-extra-doc" onClick={handleDocLinkClick}>
                <Markdown text={doc.body} />
              </div>
            </article>
            {doc.id === 'thirdparty' ? (
              <div className="legal-page__actions">
                <button
                  type="button"
                  className="btn legal-page__action"
                  onClick={() => navigate({ view: 'notice' })}
                >
                  <IconBook size={16} />
                  查看完整第三方声明
                </button>
                <button
                  type="button"
                  className="btn legal-page__action"
                  onClick={() => navigate({ view: 'licenses' })}
                >
                  <IconList size={16} />
                  查看许可证全文
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    )
  }

  // ===== 许可证列表：逐份展开阅读原文 =====
  if (view.view === 'licenses') {
    return (
      <div className="settings-extra-page legal-page">
        {backRow}
        <section className="settings-extra-hero settings-extra-hero--compact">
          <span className="settings-extra-hero__icon" aria-hidden="true">
            <IconList size={22} />
          </span>
          <div className="settings-extra-hero__text">
            <h3>开源许可证原文</h3>
            <p>
              共 {LegalDocuments.LICENSES.length} 份，均随应用包分发。点击条目展开阅读全文。
            </p>
          </div>
        </section>
        <div className="settings-extra-card legal-licenses">
          {LegalDocuments.LICENSES.map((item) => {
            const key = licenseKey(item)
            const open = openKey === key
            return (
              <div
                key={key}
                className="legal-license"
                data-open={open ? 'true' : 'false'}
              >
                <button
                  type="button"
                  className="legal-license__head"
                  aria-expanded={open}
                  onClick={() => setOpenKey(open ? '' : key)}
                >
                  <span className="legal-license__text">
                    <strong>{item.label}</strong>
                    <small>
                      {item.license} · {item.file}
                    </small>
                  </span>
                  <span className="legal-license__go" aria-hidden="true">
                    {open ? <IconChevronUp size={16} /> : <IconChevronRight size={16} />}
                  </span>
                </button>
                {open ? (
                  <div className="legal-license__body">
                    {openText.status === 'ready' ? (
                      <pre className="legal-license__pre" aria-label={`${item.label} 许可证原文`}>
                        {openText.text}
                      </pre>
                    ) : (
                      <ResourceState
                        state={openText}
                        loadingText="正在读取许可证原文…"
                        errorTitle="无法读取许可证原文"
                        file={item.file}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ===== 完整第三方声明（随包 licenses/THIRD_PARTY_NOTICES.md） =====
  return (
    <div className="settings-extra-page legal-page">
      {backRow}
      <section className="settings-extra-hero settings-extra-hero--compact">
        <span className="settings-extra-hero__icon" aria-hidden="true">
          <IconBook size={22} />
        </span>
        <div className="settings-extra-hero__text">
          <h3>完整第三方声明</h3>
          <p>随包 licenses/THIRD_PARTY_NOTICES.md · 与仓库 docs/THIRD-PARTY.md 同源</p>
        </div>
      </section>
      <article className="settings-extra-doc-card">
        {notice.status === 'ready' ? (
          <div className="msg__body settings-extra-doc" onClick={handleDocLinkClick}>
            <Markdown text={notice.text} />
          </div>
        ) : (
          <ResourceState
            state={notice}
            loadingText="正在读取完整第三方声明…"
            errorTitle="无法读取完整第三方声明"
            file={LegalDocuments.NOTICE_FILE}
          />
        )}
      </article>
      <div className="legal-page__actions">
        <button
          type="button"
          className="btn legal-page__action"
          onClick={() => navigate({ view: 'licenses' })}
        >
          <IconList size={16} />
          查看许可证全文
        </button>
      </div>
    </div>
  )
}
