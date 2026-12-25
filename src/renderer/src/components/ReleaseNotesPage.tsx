// ReleaseNotesPage: 设置 →「系统」→「更新日志」。
//
// 列表按 core/common/ReleaseNotes.ts 手工维护的产品发布顺序展示（从新到旧），
// 不按文件名、版本号或日期自动排序，也不跟随当前应用版本过滤。
// 发布说明正文随包放在 resources/releases/ 下，点击某一条后按需读取完整 Markdown，
// 再用项目现有的 Markdown 渲染器显示；返回列表由 SettingsPage 的返回键与页内返回按钮共同处理。
import { RELEASE_NOTES, type ReleaseNoteItem } from '@core/common/ReleaseNotes'
import { useBundledText } from './useBundledText'
import { handleDocLinkClick } from './docLinks'
import { Markdown } from './Markdown'
import { IconArrowLeft, IconBook, IconChevronRight, IconRefresh } from '../icons'

export interface ReleaseNotesPageProps {
  /** 当前查看的发布说明文件（ReleaseNoteItem.file）；空串表示列表 */
  selectedFile?: string
  /** 覆盖正文，只用于 SSR / 预览（传入后不发 fetch） */
  contentOverride?: string
  /** 点击列表项，由 SettingsPage 记录当前查看的文件 */
  onSelect?: (item: ReleaseNoteItem) => void
  /** 详情页的「返回更新日志」；与全局返回键同口径 */
  onBack?: () => void
}

export function ReleaseNotesPage({
  selectedFile = '',
  contentOverride,
  onSelect,
  onBack
}: ReleaseNotesPageProps = {}) {
  const state = useBundledText(selectedFile, selectedFile !== '', contentOverride)
  const current =
    selectedFile === '' ? null : RELEASE_NOTES.find((item) => item.file === selectedFile) ?? null

  if (selectedFile === '') {
    return (
      <div className="settings-extra-page release-notes">
        <section className="settings-extra-hero">
          <span className="settings-extra-hero__icon" aria-hidden="true">
            <IconBook size={26} />
          </span>
          <div className="settings-extra-hero__text">
            <h3>更新日志</h3>
            <p>各版本发布说明按从新到旧排列，集中查看随应用打包的全部历史版本。</p>
          </div>
        </section>
        <div className="settings-extra-label">
          全部版本 · {RELEASE_NOTES.length} 篇
        </div>
        <div className="settings-extra-card release-notes__list">
          {RELEASE_NOTES.map((item) => (
            <button
              key={item.file}
              type="button"
              className="settings-extra-row release-notes__item"
              onClick={() => onSelect?.(item)}
            >
              <span className="settings-extra-row__icon" aria-hidden="true">
                <IconBook size={20} />
              </span>
              <span className="settings-extra-row__text">
                <strong>{item.title}</strong>
                <small>查看发布说明</small>
              </span>
              <span className="settings-extra-row__go" aria-hidden="true">
                <IconChevronRight size={18} />
              </span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="settings-extra-page release-notes release-notes--detail">
      {onBack !== undefined ? (
        <button type="button" className="settings-extra-backrow" onClick={onBack}>
          <IconArrowLeft size={15} />
          返回更新日志
        </button>
      ) : null}
      <article className="settings-extra-doc-card" aria-label={current?.title ?? '发布说明'}>
        {state.status === 'error' ? (
          <div className="settings-extra-state" role="alert">
            <strong>无法读取发布说明</strong>
            <span>
              {selectedFile}
              {state.error !== '' ? ` · ${state.error}` : ''}
            </span>
            <button type="button" className="btn" onClick={state.retry}>
              <IconRefresh size={15} />
              重新读取
            </button>
          </div>
        ) : state.status === 'ready' ? (
          <div className="msg__body settings-extra-doc" onClick={handleDocLinkClick}>
            <Markdown text={state.text} />
          </div>
        ) : (
          <div className="settings-extra-state">正在读取发布说明…</div>
        )}
      </article>
    </div>
  )
}
