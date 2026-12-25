// 文件管理（8.0，对齐鸿蒙 WorkspaceManagerPage）：历史对话工作区的浏览 / 预览 / 重命名 /
// 删除 / 上传 / 新建文件夹 / 打包导出 / 分享。全屏独立页，入口在侧栏「新建会话」下方。
//
// 外观沿用 Android 用量/设置页的视觉语言（浅灰底、白色卡片、圆角、红色仅用于危险操作），
// 不复刻鸿蒙 8.0 的玻璃/胶囊/品牌蓝卡片。窄屏规则自包含在 fileManager.css 末尾。
//
// 所有读写经 window.guncat.workspaceManager（Electron IPC 与 Android WebView 两套宿主都实现）；
// 写操作直接作用于会话真实工作区目录，宿主在成功后 emit workspace:changed：
// 当前会话的侧栏工作区会立刻刷新，返回聊天页看到的就是最新文件。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Constants } from '@core/common/Constants'
import type {
  AgentDto,
  WorkspaceEntryDto,
  WorkspaceManagerSpaceDto
} from '@ipc/contract'
import { conversationTitle } from '../conversations'
import { useStore } from '../store'
import {
  IconArrowLeft,
  IconArrowUp,
  IconAudio,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClose,
  IconCode,
  IconDownload,
  IconEdit,
  IconFile,
  IconFolder,
  IconImage,
  IconPdf,
  IconRefresh,
  IconShare,
  IconTrash,
  IconVideo,
  IconWarning,
  IconZip
} from '../icons'
import '../fileManager.css'

// 与宿主 WorkspaceManagerService 的预览口径一致：128KB 文本、图片页内预览、其余走系统打开。
// （渲染层不能 import @core/service —— 那里有 node:fs；这两份清单很小，与 hmos 页面一样就地声明。）
const TEXT_PREVIEW_EXTS: string[] = [
  'txt', 'md', 'markdown', 'json', 'jsonl', 'csv', 'tsv', 'log', 'xml', 'yaml', 'yml',
  'toml', 'ini', 'conf', 'cfg', 'properties', 'env', 'plist', 'html', 'htm', 'css',
  'js', 'mjs', 'jsx', 'ts', 'tsx', 'py', 'java', 'kt', 'kts', 'c', 'h', 'cpp', 'hpp',
  'cs', 'go', 'rs', 'rb', 'php', 'sql', 'sh', 'bash', 'bat', 'gradle', 'swift', 'dart', 'r'
]
const INLINE_IMAGE_EXTS: string[] = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']
const CODE_EXTS: string[] = [
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'java', 'kt', 'kts', 'c', 'h', 'cpp', 'hpp',
  'cs', 'go', 'rs', 'rb', 'php', 'sql', 'sh', 'bash', 'json', 'jsonl', 'html', 'htm', 'css',
  'xml', 'yaml', 'yml', 'toml', 'gradle', 'swift', 'dart', 'r'
]

type ModeFilter = 'all' | 'work' | 'interactive' | 'chat'
type SpaceSort = 'mtime_desc' | 'mtime_asc' | 'created_desc' | 'created_asc' | 'title_asc'

const MODE_FILTERS: Array<{ value: ModeFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'work', label: '工作模式' },
  { value: 'interactive', label: '交互模式' },
  { value: 'chat', label: '聊天' }
]

// 排序项与鸿蒙 8.0 同序、同文案；逻辑在下方 sortSpaces（与 hmos applySpaceFilter 同比较器）
const SORT_OPTIONS: Array<{ value: SpaceSort; label: string }> = [
  { value: 'mtime_desc', label: '最近修改' },
  { value: 'mtime_asc', label: '最早修改' },
  { value: 'created_desc', label: '最近创建' },
  { value: 'created_asc', label: '最早创建' },
  { value: 'title_asc', label: '按名称' }
]
const DEFAULT_SORT: SpaceSort = 'mtime_desc'

function sortLabelOf(value: SpaceSort): string {
  const found = SORT_OPTIONS.find((option) => option.value === value)
  return found !== undefined ? found.label : '最近修改'
}

interface PreviewState {
  rel: string
  title: string
  kind: 'text' | 'image'
  loading: boolean
  text: string
  dataUrl: string
  note: string
}

interface NameDialogState {
  mode: 'rename' | 'mkdir'
  /** 被改名的条目路径，或新文件夹的父目录（'' = 根） */
  targetRel: string
  title: string
  confirmLabel: string
  original: string
  value: string
  error: string
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function extOf(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot < 0 || dot === name.length - 1) {
    return ''
  }
  return name.substring(dot + 1).toLowerCase()
}

/** 与 WorkFileService.formatSize 同风格的体积显示 */
function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return ''
  }
  if (bytes < 1024) {
    return String(bytes) + ' B'
  }
  const units: string[] = ['KB', 'MB', 'GB', 'TB']
  let value: number = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value = value / 1024
    i++
  }
  const rounded: number = Math.round(value * 10) / 10
  return String(rounded) + ' ' + units[i]
}

function pad2(n: number): string {
  return n < 10 ? '0' + String(n) : String(n)
}

/** 文件管理页时间：今年省略年份；时间戳 0 不显示。接受毫秒。 */
function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return ''
  }
  const d: Date = new Date(ms)
  const now: Date = new Date()
  let out: string = d.getFullYear() === now.getFullYear() ? '' : String(d.getFullYear()) + '-'
  out += pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
  return out
}

function modeLabel(mode: string): string {
  if (mode === Constants.MODE_WORK) {
    return '工作模式'
  }
  if (mode === Constants.MODE_INTERACTIVE) {
    return '交互模式'
  }
  return '聊天'
}

function isTextPreviewExt(name: string): boolean {
  return TEXT_PREVIEW_EXTS.indexOf(extOf(name)) !== -1
}

function isInlineImageExt(name: string): boolean {
  return INLINE_IMAGE_EXTS.indexOf(extOf(name)) !== -1
}

/** 按扩展名给出文件图标（复用 Android 现有图标集） */
function FileGlyph({ name, size }: { name: string; size?: number }) {
  const s = size ?? 20
  const ext = extOf(name)
  if (INLINE_IMAGE_EXTS.indexOf(ext) !== -1 || ext === 'svg' || ext === 'ico' || ext === 'avif') {
    return <IconImage size={s} />
  }
  if (ext === 'pdf') {
    return <IconPdf size={s} />
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].indexOf(ext) !== -1) {
    return <IconZip size={s} />
  }
  if (['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac'].indexOf(ext) !== -1) {
    return <IconAudio size={s} />
  }
  if (['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'].indexOf(ext) !== -1) {
    return <IconVideo size={s} />
  }
  if (CODE_EXTS.indexOf(ext) !== -1) {
    return <IconCode size={s} />
  }
  return <IconFile size={s} />
}

/** 主列表筛选 + 排序（比较器逐条对齐鸿蒙 8.0 WorkspaceManagerPage.applySpaceFilter） */
function filterAndSortSpaces(
  all: WorkspaceManagerSpaceDto[],
  filter: ModeFilter,
  sort: SpaceSort,
  titleOf: (space: WorkspaceManagerSpaceDto) => string
): WorkspaceManagerSpaceDto[] {
  const out: WorkspaceManagerSpaceDto[] = []
  for (let i = 0; i < all.length; i++) {
    const space = all[i]
    if (filter !== 'all' && space.mode !== filter) {
      continue
    }
    out.push(space)
  }
  out.sort((a, b) => {
    if (sort === 'mtime_asc') {
      if (a.mtime !== b.mtime) {
        return a.mtime - b.mtime
      }
      return a.createdAt - b.createdAt
    }
    if (sort === 'created_desc') {
      if (b.createdAt !== a.createdAt) {
        return b.createdAt - a.createdAt
      }
      return b.mtime - a.mtime
    }
    if (sort === 'created_asc') {
      if (a.createdAt !== b.createdAt) {
        return a.createdAt - b.createdAt
      }
      return b.mtime - a.mtime
    }
    if (sort === 'title_asc') {
      const byTitle = titleOf(a).localeCompare(titleOf(b))
      if (byTitle !== 0) {
        return byTitle
      }
      return b.createdAt - a.createdAt
    }
    if (b.mtime !== a.mtime) {
      return b.mtime - a.mtime
    }
    return b.createdAt - a.createdAt
  })
  return out
}

export function FileManagerPage() {
  const engines: AgentDto[] = useStore((s) => s.engines)
  const openFileManager = useStore((s) => s.openFileManager)
  const pushNotice = useStore((s) => s.pushNotice)

  // ===== 主列表（所有有内容的工作区） =====
  const [spaces, setSpaces] = useState<WorkspaceManagerSpaceDto[]>([])
  const [spacesLoading, setSpacesLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string>('')
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [spaceSort, setSpaceSort] = useState<SpaceSort>(DEFAULT_SORT)
  // 排序菜单用本页自己的 .overlay 弹层（而不是 Picker 的 portal）：Android 硬件返回键
  // 的现有选择器能命中 .overlay .icon-btn，点关闭键即可收起菜单，不会被当成页面返回。
  const [sortOpen, setSortOpen] = useState<boolean>(false)

  // ===== 视图层级：'spaces' 对话工作区列表 | 'files' 某个工作区内的目录浏览 =====
  const [view, setView] = useState<'spaces' | 'files'>('spaces')
  const [current, setCurrent] = useState<WorkspaceManagerSpaceDto | null>(null)
  const [currentDir, setCurrentDir] = useState<string>('')
  const [entries, setEntries] = useState<WorkspaceEntryDto[]>([])
  const [entriesLoading, setEntriesLoading] = useState<boolean>(false)
  const [entriesError, setEntriesError] = useState<string>('')

  // ===== 异步系统面板 / 导出 / 上传期间忽略重复点击 =====
  const [busy, setBusy] = useState<boolean>(false)

  // ===== 页内浮层 =====
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const [nameDialog, setNameDialog] = useState<NameDialogState | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<WorkspaceEntryDto | null>(null)

  const bodyRef = useRef<HTMLDivElement>(null)
  // 每次列举请求一个序号：快速切目录/刷新时丢弃过期响应
  const entriesSeqRef = useRef<number>(0)

  const titleOf = useCallback(
    (space: WorkspaceManagerSpaceDto): string => {
      const title = conversationTitle(
        { title: space.title, agentId: space.agentId, mode: space.mode },
        engines
      )
      return title !== '' ? title : '工作区文件'
    },
    [engines]
  )

  const loadSpaces = useCallback(async (): Promise<void> => {
    setSpacesLoading(true)
    try {
      const list = await window.guncat.workspaceManager.list()
      setSpaces(list)
      setLoadError('')
    } catch (e) {
      setLoadError(errText(e))
    } finally {
      setSpacesLoading(false)
    }
  }, [])

  const loadEntries = useCallback(async (convId: string, dir: string): Promise<void> => {
    const seq = ++entriesSeqRef.current
    setEntriesLoading(true)
    try {
      const list = await window.guncat.workspaceManager.listDir(convId, dir)
      if (seq !== entriesSeqRef.current) {
        return
      }
      setEntries(list)
      setEntriesError('')
    } catch (e) {
      if (seq !== entriesSeqRef.current) {
        return
      }
      setEntries([])
      setEntriesError(errText(e))
    } finally {
      if (seq === entriesSeqRef.current) {
        setEntriesLoading(false)
      }
    }
  }, [])

  // 首次挂载读取工作区主列表（页面关闭即卸载，下次打开重新读盘，看到最新内容）
  useEffect(() => {
    void loadSpaces()
  }, [loadSpaces])

  // 切视图 / 切目录后回到内容顶部
  useEffect(() => {
    if (bodyRef.current !== null) {
      bodyRef.current.scrollTop = 0
    }
  }, [view, currentDir])

  const filteredSpaces = useMemo(
    () => filterAndSortSpaces(spaces, modeFilter, spaceSort, titleOf),
    [spaces, modeFilter, spaceSort, titleOf]
  )

  const breadcrumbs = useMemo(() => {
    const out: Array<{ label: string; path: string }> = [{ label: '根目录', path: '' }]
    if (currentDir !== '') {
      const parts = currentDir.split('/')
      let p = ''
      for (let i = 0; i < parts.length; i++) {
        if (parts[i] === '') {
          continue
        }
        p = p === '' ? parts[i] : p + '/' + parts[i]
        out.push({ label: parts[i], path: p })
      }
    }
    return out
  }, [currentDir])

  // ===== 导航 =====

  function openSpace(space: WorkspaceManagerSpaceDto): void {
    if (busy) {
      return
    }
    setCurrent(space)
    setCurrentDir('')
    setEntries([])
    setEntriesError('')
    setView('files')
    void loadEntries(space.conversationId, '')
  }

  function navigateToDir(path: string): void {
    if (busy || current === null || path === currentDir) {
      return
    }
    setCurrentDir(path)
    void loadEntries(current.conversationId, path)
  }

  /** 顶部返回键：目录内回上一级（根目录则回工作区列表）；工作区列表则关闭页面 */
  function goUp(): void {
    if (busy) {
      return
    }
    if (view === 'files' && current !== null) {
      if (currentDir !== '') {
        const cut = currentDir.lastIndexOf('/')
        const parent = cut < 0 ? '' : currentDir.substring(0, cut)
        setCurrentDir(parent)
        void loadEntries(current.conversationId, parent)
        return
      }
      setCurrent(null)
      setCurrentDir('')
      setEntries([])
      setEntriesError('')
      entriesSeqRef.current++
      setView('spaces')
      void loadSpaces()
      return
    }
    openFileManager(false)
  }

  async function refresh(): Promise<void> {
    if (busy) {
      return
    }
    if (view === 'spaces' || current === null) {
      await loadSpaces()
      return
    }
    await loadEntries(current.conversationId, currentDir)
  }

  function onEntryTap(entry: WorkspaceEntryDto): void {
    if (busy || current === null) {
      return
    }
    if (entry.isDirectory) {
      navigateToDir(entry.path)
      return
    }
    void previewEntry(entry)
  }

  // ===== 预览 =====

  async function openWithSystem(convId: string, rel: string, dirAtCall: string): Promise<void> {
    try {
      await window.guncat.workspaceManager.openFile(convId, rel)
    } catch (e) {
      pushNotice('error', '打开失败：' + errText(e))
      // 文件可能已被外部删除：刷新当前目录
      await loadEntries(convId, dirAtCall)
    }
  }

  async function previewEntry(entry: WorkspaceEntryDto): Promise<void> {
    if (current === null) {
      return
    }
    const convId = current.conversationId
    const dirAtCall = currentDir
    const name = entry.name
    const ext = extOf(name)
    if (TEXT_PREVIEW_EXTS.indexOf(ext) !== -1) {
      setPreview({ rel: entry.path, title: name, kind: 'text', loading: true, text: '', dataUrl: '', note: '' })
      try {
        const res = await window.guncat.workspaceManager.read(convId, entry.path)
        setPreview((p) => {
          if (p === null || p.rel !== entry.path) {
            return p
          }
          const note = res.truncated
            ? '仅预览前 128 KB（文件共 ' + formatSize(res.size) + '）'
            : formatSize(res.size)
          return { ...p, loading: false, text: res.text, note }
        })
      } catch (e) {
        setPreview(null)
        pushNotice('error', '预览失败：' + errText(e))
        await loadEntries(convId, dirAtCall)
      }
      return
    }
    if (INLINE_IMAGE_EXTS.indexOf(ext) !== -1) {
      setPreview({ rel: entry.path, title: name, kind: 'image', loading: true, text: '', dataUrl: '', note: '' })
      try {
        const bin = await window.guncat.workspaceManager.readBinary(convId, entry.path)
        setPreview((p) => {
          if (p === null || p.rel !== entry.path) {
            return p
          }
          return { ...p, loading: false, dataUrl: bin.dataUrl, note: formatSize(bin.size) }
        })
      } catch (e) {
        setPreview(null)
        pushNotice('error', '预览失败：' + errText(e))
        await loadEntries(convId, dirAtCall)
      }
      return
    }
    // 其余格式：走系统默认程序 / 「打开方式」
    await openWithSystem(convId, entry.path, dirAtCall)
  }

  /** 预览浮层里的「打开方式」：交给系统打开（移动端是系统选择器，桌面是默认程序） */
  async function openPreviewExternal(): Promise<void> {
    if (preview === null || current === null) {
      return
    }
    await openWithSystem(current.conversationId, preview.rel, currentDir)
  }

  // ===== 分享 / 导出 =====

  async function shareEntry(entry: WorkspaceEntryDto): Promise<void> {
    if (busy || current === null || entry.isDirectory) {
      return
    }
    setBusy(true)
    try {
      const result = await window.guncat.workspaceManager.share(current.conversationId, entry.path)
      if (result.status === 'shared') {
        pushNotice('info', result.message !== undefined ? result.message : '已打开分享：' + entry.name)
      } else if (result.status === 'saved') {
        pushNotice(
          'info',
          result.message !== undefined ? result.message : '已保存到 ' + (result.path ?? entry.name)
        )
      } else if (result.status === 'canceled') {
        // 用户取消，不提示
      } else {
        pushNotice('error', '分享失败：' + (result.message ?? '未知原因'))
      }
    } catch (e) {
      pushNotice('error', '分享失败：' + errText(e))
    } finally {
      setBusy(false)
    }
  }

  /** 单文件 / 文件夹 / 整个工作区的导出统一走 workspaceManager.exportZip → transfer 通道 */
  async function exportSelection(rel: string | undefined, label: string): Promise<void> {
    if (busy || current === null) {
      return
    }
    setBusy(true)
    try {
      const result = await window.guncat.workspaceManager.exportZip(current.conversationId, rel)
      if (result.saved) {
        const where = result.path !== undefined && result.path !== '' ? result.path : label
        pushNotice('info', '已保存到 ' + where)
      } else if (result.canceled === true) {
        // 用户取消保存位置选择：不提示
      } else {
        pushNotice('error', '导出失败：' + (result.error ?? '未知原因'))
      }
    } catch (e) {
      pushNotice('error', '导出失败：' + errText(e))
    } finally {
      setBusy(false)
    }
  }

  async function exportEntry(entry: WorkspaceEntryDto): Promise<void> {
    const label = entry.isDirectory ? entry.name + '.zip' : entry.name
    await exportSelection(entry.path, label)
  }

  async function exportAll(): Promise<void> {
    if (busy || current === null) {
      return
    }
    if (currentDir === '' && entries.length === 0) {
      pushNotice('warn', '工作区为空，没有可导出的文件')
      return
    }
    await exportSelection(undefined, '工作区压缩包')
  }

  // ===== 上传 / 新建文件夹 / 重命名 / 删除 =====

  async function uploadFiles(): Promise<void> {
    if (busy || current === null) {
      return
    }
    const convId = current.conversationId
    const dirAtCall = currentDir
    setBusy(true)
    try {
      const outcome = await window.guncat.workspaceManager.upload(convId, dirAtCall)
      if (outcome.canceled) {
        return
      }
      if (outcome.imported > 0) {
        await loadEntries(convId, dirAtCall)
      }
      if (outcome.imported > 0 && outcome.failed.length > 0) {
        pushNotice('warn', '已导入 ' + outcome.imported + ' 个文件，' + outcome.failed.length + ' 个失败')
      } else if (outcome.imported > 0) {
        pushNotice('info', '已导入 ' + outcome.imported + ' 个文件')
      } else if (outcome.failed.length > 0) {
        pushNotice('error', '导入失败：' + outcome.failed.join('、'))
      } else {
        pushNotice('warn', '没有文件被导入')
      }
    } catch (e) {
      pushNotice('error', '上传失败：' + errText(e))
    } finally {
      setBusy(false)
    }
  }

  function requestRename(entry: WorkspaceEntryDto): void {
    if (busy) {
      return
    }
    setNameDialog({
      mode: 'rename',
      targetRel: entry.path,
      title: '重命名',
      confirmLabel: '保存',
      original: entry.name,
      value: entry.name,
      error: ''
    })
  }

  function requestCreateFolder(): void {
    if (busy || current === null) {
      return
    }
    setNameDialog({
      mode: 'mkdir',
      targetRel: currentDir,
      title: '新建文件夹',
      confirmLabel: '创建',
      original: '',
      value: '',
      error: ''
    })
  }

  function closeNameDialog(): void {
    if (busy) {
      return
    }
    setNameDialog(null)
  }

  async function confirmNameDialog(): Promise<void> {
    if (busy || nameDialog === null || current === null) {
      return
    }
    const dialog = nameDialog
    const convId = current.conversationId
    const dirAtCall = currentDir
    const value = dialog.value.trim()
    if (dialog.mode === 'rename' && value === dialog.original) {
      setNameDialog(null)
      return
    }
    setBusy(true)
    try {
      const result =
        dialog.mode === 'rename'
          ? await window.guncat.workspaceManager.rename(convId, dialog.targetRel, value)
          : await window.guncat.workspaceManager.createFolder(convId, dialog.targetRel, value)
      if (!result.ok) {
        setNameDialog((d) => (d === null ? d : { ...d, error: result.error ?? '操作失败' }))
        return
      }
      setNameDialog(null)
      pushNotice('info', dialog.mode === 'rename' ? '已重命名' : '已新建文件夹')
      await loadEntries(convId, dirAtCall)
    } catch (e) {
      setNameDialog((d) => (d === null ? d : { ...d, error: errText(e) }))
    } finally {
      setBusy(false)
    }
  }

  function requestDelete(entry: WorkspaceEntryDto): void {
    if (busy) {
      return
    }
    setConfirmDelete(entry)
  }

  function closeConfirmDelete(): void {
    if (busy) {
      return
    }
    setConfirmDelete(null)
  }

  async function confirmDeleteEntry(): Promise<void> {
    if (busy || confirmDelete === null || current === null) {
      return
    }
    const entry = confirmDelete
    const convId = current.conversationId
    const dirAtCall = currentDir
    setBusy(true)
    try {
      const result = await window.guncat.workspaceManager.remove(convId, entry.path)
      setConfirmDelete(null)
      if (!result.ok) {
        pushNotice('error', result.error ?? '删除失败')
      } else {
        pushNotice('info', '已删除')
      }
      await loadEntries(convId, dirAtCall)
    } catch (e) {
      setConfirmDelete(null)
      pushNotice('error', '删除失败：' + errText(e))
    } finally {
      setBusy(false)
    }
  }

  // Esc：桌面端逐层关闭浮层（Android 硬件返回键由 MainActivity 点 .overlay .icon-btn /
  // .instruction-editor__back 命中本页的关闭键与返回键，路径见下方 class）
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return
      }
      if (preview !== null) {
        setPreview(null)
        return
      }
      if (nameDialog !== null && !busy) {
        setNameDialog(null)
        return
      }
      if (confirmDelete !== null && !busy) {
        setConfirmDelete(null)
        return
      }
      if (sortOpen) {
        setSortOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, nameDialog, confirmDelete, sortOpen, busy])

  // ===== 渲染 =====

  const headingTitle =
    view === 'files' && current !== null ? titleOf(current) : '文件管理'
  const headingSubtitle =
    view === 'files' && current !== null
      ? modeLabel(current.mode) + ' · ' + (currentDir === '' ? '根目录' : currentDir)
      : '浏览 / 预览 / 整理所有历史对话工作区里的文件'

  return (
    <div className="fm-page">
      <header className="fm-page__head">
        <div className="fm-page__head-inner">
          <button
            type="button"
            className="icon-btn fm-head__back instruction-editor__back"
            title={view === 'files' && currentDir !== '' ? '返回上一级' : view === 'files' ? '返回工作区列表' : '返回'}
            aria-label="返回"
            disabled={busy}
            onClick={goUp}
          >
            <IconArrowLeft size={21} />
          </button>
          <div className="fm-page__heading">
            <strong>{headingTitle}</strong>
            <span>{headingSubtitle}</span>
          </div>
          <button
            type="button"
            className="icon-btn fm-head__refresh"
            title="刷新"
            aria-label="刷新"
            disabled={busy || spacesLoading || entriesLoading}
            onClick={() => void refresh()}
          >
            <IconRefresh size={18} />
          </button>
        </div>
      </header>

      <div className="fm-page__body" ref={bodyRef}>
        {view === 'spaces' ? (
          <>
            {loadError !== '' ? (
              <div className="fm-error" role="alert">
                <IconWarning size={17} />
                <span>读取工作区失败：{loadError}</span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => void loadSpaces()}>
                  重试
                </button>
              </div>
            ) : null}

            {spaces.length > 0 ? (
              <div className="fm-controls">
                <div className="fm-chips" role="tablist" aria-label="按模式筛选">
                  {MODE_FILTERS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      role="tab"
                      aria-selected={modeFilter === item.value}
                      className="fm-chip"
                      data-active={modeFilter === item.value}
                      onClick={() => setModeFilter(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="fm-sort-btn"
                  title="排序方式"
                  aria-label="排序方式"
                  aria-haspopup="listbox"
                  aria-expanded={sortOpen}
                  onClick={() => setSortOpen(true)}
                >
                  <span className="fm-sort-btn__prefix">排序</span>
                  <span className="fm-sort-btn__value">{sortLabelOf(spaceSort)}</span>
                  <IconChevronDown size={12} />
                </button>
              </div>
            ) : null}

            {spacesLoading && spaces.length === 0 ? (
              <div className="fm-empty">
                <IconFolder size={44} />
                <strong>正在读取文件…</strong>
              </div>
            ) : spaces.length === 0 ? (
              loadError === '' ? (
                <div className="fm-empty">
                  <IconFolder size={44} />
                  <strong>暂无文件</strong>
                  <span>历史对话里还没有带文件的工作区。在工作 / 交互模式对话中产出文件，或用「上传」添加后再回来看看。</span>
                </div>
              ) : null
            ) : filteredSpaces.length === 0 ? (
              <div className="fm-empty">
                <IconFolder size={44} />
                <strong>当前筛选下暂无文件夹</strong>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setModeFilter('all')}>
                  查看全部
                </button>
              </div>
            ) : (
              <div className="fm-spaces">
                {filteredSpaces.map((space) => (
                  <button
                    key={space.conversationId}
                    type="button"
                    className="fm-space"
                    title={titleOf(space)}
                    onClick={() => openSpace(space)}
                  >
                    <span className="fm-space__icon">
                      <IconFolder size={22} />
                    </span>
                    <span className="fm-space__main">
                      <span className="fm-space__title">{titleOf(space)}</span>
                      <span className="fm-space__meta">
                        <span className="fm-space__mode">{modeLabel(space.mode)}</span>
                        <span>
                          {space.fileCount} 个文件
                          {space.dirCount > 0 ? ' · ' + space.dirCount + ' 个文件夹' : ''}
                        </span>
                        {space.mtime > 0 ? (
                          <span className="fm-space__time">最近修改 {formatTime(space.mtime)}</span>
                        ) : null}
                      </span>
                    </span>
                    <IconChevronRight size={16} className="fm-space__chev" />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : current === null ? null : (
          <>
            <nav className="fm-crumbs" aria-label="当前路径">
              {breadcrumbs.map((crumb, index) => (
                <span key={crumb.path === '' ? '__root__' : crumb.path} className="fm-crumb-wrap">
                  {index > 0 ? <IconChevronRight size={12} className="fm-crumb__sep" /> : null}
                  <button
                    type="button"
                    className="fm-crumb"
                    data-current={index === breadcrumbs.length - 1}
                    aria-current={index === breadcrumbs.length - 1 ? 'location' : undefined}
                    disabled={index === breadcrumbs.length - 1 || busy}
                    title={crumb.label}
                    onClick={() => navigateToDir(crumb.path)}
                  >
                    {crumb.label}
                  </button>
                </span>
              ))}
            </nav>

            <div className="fm-toolbar">
              <button
                type="button"
                className="btn btn--sm fm-tool"
                disabled={busy}
                onClick={() => void uploadFiles()}
                title="从设备选择文件导入到当前目录"
              >
                <IconArrowUp size={14} />
                上传
              </button>
              <button
                type="button"
                className="btn btn--sm fm-tool"
                disabled={busy}
                onClick={requestCreateFolder}
                title="在当前目录新建文件夹"
              >
                <IconFolder size={14} />
                新建文件夹
              </button>
              <button
                type="button"
                className="btn btn--sm fm-tool"
                disabled={busy}
                onClick={() => void exportAll()}
                title="把整个工作区打包成 ZIP 导出"
              >
                <IconDownload size={14} />
                导出全部
              </button>
            </div>

            {entriesError !== '' ? (
              <div className="fm-error" role="alert">
                <IconWarning size={17} />
                <span>读取目录失败：{entriesError}</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => void loadEntries(current.conversationId, currentDir)}
                >
                  重试
                </button>
              </div>
            ) : null}

            {entriesLoading && entries.length === 0 ? (
              <div className="fm-empty">
                <IconFolder size={44} />
                <strong>正在读取目录…</strong>
              </div>
            ) : entries.length === 0 ? (
              entriesError === '' ? (
                <div className="fm-empty">
                  <IconFolder size={44} />
                  <strong>{currentDir === '' ? '暂无文件' : '空文件夹'}</strong>
                  <span>
                    {currentDir === ''
                      ? '这个工作区还没有文件。点上方「上传」从设备添加，或「新建文件夹」先分好类。'
                      : '这个文件夹是空的。可以上传文件到这里。'}
                  </span>
                </div>
              ) : null
            ) : (
              <div className="fm-entries">
                {entries.map((entry) => {
                  const timeText = formatTime(entry.modifiedAt)
                  const subtitle = entry.isDirectory
                    ? '文件夹' + (timeText !== '' ? ' · ' + timeText : '')
                    : formatSize(entry.size) + (timeText !== '' ? ' · ' + timeText : '')
                  return (
                    <div className="fm-entry" key={entry.path}>
                      <button
                        type="button"
                        className="fm-entry__main"
                        title={entry.name}
                        disabled={busy}
                        onClick={() => onEntryTap(entry)}
                      >
                        <span className="fm-entry__icon" data-dir={entry.isDirectory}>
                          {entry.isDirectory ? <IconFolder size={20} /> : <FileGlyph name={entry.name} size={20} />}
                        </span>
                        <span className="fm-entry__text">
                          <span className="fm-entry__name">{entry.name}</span>
                          <span className="fm-entry__sub">{subtitle}</span>
                        </span>
                      </button>
                      <div className="fm-entry__actions">
                        {!entry.isDirectory ? (
                          <button
                            type="button"
                            className="icon-btn fm-entry__act"
                            title="分享"
                            aria-label={'分享 ' + entry.name}
                            disabled={busy}
                            onClick={() => void shareEntry(entry)}
                          >
                            <IconShare size={15} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn fm-entry__act"
                          title={entry.isDirectory ? '打包导出' : '导出'}
                          aria-label={'导出 ' + entry.name}
                          disabled={busy}
                          onClick={() => void exportEntry(entry)}
                        >
                          <IconDownload size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn fm-entry__act"
                          title="重命名"
                          aria-label={'重命名 ' + entry.name}
                          disabled={busy}
                          onClick={() => requestRename(entry)}
                        >
                          <IconEdit size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn fm-entry__act fm-entry__act--danger"
                          title="删除"
                          aria-label={'删除 ' + entry.name}
                          disabled={busy}
                          onClick={() => requestDelete(entry)}
                        >
                          <IconTrash size={15} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* 排序方式弹层：.overlay + .dialog，硬件返回键点第一个 .icon-btn 关闭（不触发页面返回） */}
      {sortOpen ? (
        <div
          className="overlay fm-dialog-overlay"
          role="presentation"
          onClick={() => setSortOpen(false)}
        >
          <div
            className="dialog fm-dialog fm-sort-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="排序方式"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dialog__head">
              <span>排序方式</span>
              <button
                type="button"
                className="icon-btn"
                title="关闭"
                aria-label="关闭"
                onClick={() => setSortOpen(false)}
              >
                <IconClose size={18} />
              </button>
            </div>
            <div className="fm-sort-list" role="listbox" aria-label="排序方式">
              {SORT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={spaceSort === option.value}
                  className="fm-sort-option"
                  data-active={spaceSort === option.value}
                  onClick={() => {
                    setSpaceSort(option.value)
                    setSortOpen(false)
                  }}
                >
                  <span>{option.label}</span>
                  {spaceSort === option.value ? <IconCheck size={16} /> : null}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* 页内预览：外层用 .overlay —— Android 硬件返回键会点其中第一个 .icon-btn（关闭键） */}
      {preview !== null ? (
        <div
          className="overlay fm-preview"
          role="presentation"
          onClick={() => setPreview(null)}
        >
          <div
            className="fm-preview__panel"
            role="dialog"
            aria-modal="true"
            aria-label={'预览 ' + preview.title}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="fm-preview__head">
              <span className="fm-preview__icon">
                <FileGlyph name={preview.title} size={18} />
              </span>
              <div className="fm-preview__title">
                <strong>{preview.title}</strong>
                {preview.note !== '' ? <span>{preview.note}</span> : null}
              </div>
              {!preview.loading ? (
                <button
                  type="button"
                  className="btn btn--sm fm-preview__open"
                  title="用系统程序或「打开方式」打开原文件"
                  onClick={() => void openPreviewExternal()}
                >
                  打开方式
                </button>
              ) : null}
              <button
                type="button"
                className="icon-btn fm-preview__close"
                title="关闭预览"
                aria-label="关闭预览"
                onClick={() => setPreview(null)}
              >
                <IconClose size={18} />
              </button>
            </div>
            <div className="fm-preview__body" data-kind={preview.kind}>
              {preview.loading ? (
                <div className="fm-preview__loading">正在读取…</div>
              ) : preview.kind === 'text' ? (
                <pre className="fm-preview__text">{preview.text === '' ? '（空文件）' : preview.text}</pre>
              ) : (
                <img className="fm-preview__img" src={preview.dataUrl} alt={preview.title} />
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* 重命名 / 新建文件夹弹窗：.overlay + .dialog 沿用 Android 现有弹层样式（窄屏居中卡片） */}
      {nameDialog !== null ? (
        <div
          className="overlay fm-dialog-overlay"
          role="presentation"
          onClick={closeNameDialog}
        >
          <div
            className="dialog fm-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={nameDialog.title}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dialog__head">
              <span>{nameDialog.title}</span>
              <button
                type="button"
                className="icon-btn"
                title="关闭"
                aria-label="关闭"
                disabled={busy}
                onClick={closeNameDialog}
              >
                <IconClose size={18} />
              </button>
            </div>
            <div className="dialog__body">
              <div className="field fm-dialog__field">
                <label htmlFor="fm-name-input">
                  {nameDialog.mode === 'rename' ? '新名称' : '文件夹名称'}
                </label>
                <input
                  id="fm-name-input"
                  type="text"
                  autoFocus
                  maxLength={120}
                  value={nameDialog.value}
                  placeholder={nameDialog.mode === 'rename' ? '输入新名称' : '输入文件夹名称'}
                  onChange={(event) => {
                    const next = event.target.value
                    setNameDialog((d) => (d === null ? d : { ...d, value: next, error: '' }))
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void confirmNameDialog()
                    }
                  }}
                />
              </div>
              {nameDialog.error !== '' ? (
                <div className="fm-dialog__error" role="alert">
                  {nameDialog.error}
                </div>
              ) : null}
            </div>
            <div className="dialog__foot">
              <button type="button" className="btn" disabled={busy} onClick={closeNameDialog}>
                取消
              </button>
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy}
                onClick={() => void confirmNameDialog()}
              >
                {busy ? '处理中…' : nameDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 删除二次确认 */}
      {confirmDelete !== null ? (
        <div
          className="overlay fm-dialog-overlay"
          role="presentation"
          onClick={closeConfirmDelete}
        >
          <div
            className="dialog fm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-label={(confirmDelete.isDirectory ? '删除文件夹' : '删除文件')}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dialog__head">
              <span>{confirmDelete.isDirectory ? '删除文件夹' : '删除文件'}</span>
              <button
                type="button"
                className="icon-btn"
                title="关闭"
                aria-label="关闭"
                disabled={busy}
                onClick={closeConfirmDelete}
              >
                <IconClose size={18} />
              </button>
            </div>
            <div className="dialog__body">
              <p className="fm-dialog__message">
                {confirmDelete.isDirectory
                  ? '将删除文件夹「' + confirmDelete.name + '」及其中的全部内容，且不可恢复。确定继续吗？'
                  : '将删除文件「' + confirmDelete.name + '」，且不可恢复。确定继续吗？'}
              </p>
            </div>
            <div className="dialog__foot">
              <button type="button" className="btn" disabled={busy} onClick={closeConfirmDelete}>
                取消
              </button>
              <button
                type="button"
                className="btn fm-btn--danger"
                disabled={busy}
                onClick={() => void confirmDeleteEntry()}
              >
                {busy ? '删除中…' : '删除'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
