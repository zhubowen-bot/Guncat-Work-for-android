import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type {
  ApiConfigDto,
  CredentialStateDto,
  MultimodalConfigDto,
  SearchEngineDto
} from '@ipc/contract'
// 多模态默认地址/模型与主进程 MultimodalConfig.default() 用的是同一份常量。
// 面板保存时若把这两个字段存成空串，会把默认的智谱地址与 glm-4.6v-flash 冲掉，
// 「先行解析附件」随即失效 —— 所以规整时要能拿到这里的默认值（见 normalizeMultimodal）。
import { Constants } from '@core/common/Constants'
import { InteractiveTiers } from '@core/common/InteractiveTiers'
import { RELEASE_NOTES } from '@core/common/ReleaseNotes'
import { PersonalInstruction } from '@core/model/PersonalInstruction'
import { setAigcMarkEnabled, useAigcMarkEnabled } from '../aigcState'
import { useStore } from '../store'
import { useSpeech } from '../speech/speechStore'
import {
  IconArrowLeft,
  IconBook,
  IconBrain,
  IconChart,
  IconCheck,
  IconChevronRight,
  IconCode,
  IconGlobe,
  IconImage,
  IconInfo,
  IconMic,
  IconPersonalInstruction,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconShield,
  IconSparkle,
  IconSpeaker,
  IconStar,
  IconTrash
} from '../icons'
import { Picker } from './Picker'
import { PersonalInstructionsPanel, instructionListSummary } from './PersonalInstructionsPanel'
import { ReleaseNotesPage } from './ReleaseNotesPage'
import { DeepSeekGuidePage } from './DeepSeekGuidePage'
import {
  LegalPage,
  legalBackLabel,
  legalParentView,
  legalTitleOf,
  type LegalViewState
} from './LegalPage'
import '../settings-extra.css'
import {
  reinstallBundled,
  setShellBackend,
  shellBackend,
  shellBridgeAvailable,
  shellInfo
} from '../shellSettings'
import type { ShellBackend, ShellInfo } from '../shellSettings'

/**
 * 接入方式的文案表。三条占位符/提示逐字对齐原版 SettingsPanel.ets 的
 * getBaseUrlPlaceholder() / getModelPlaceholder() / getHint()（802-839 行）：
 * 这些字串是用户判断「这个接入方式该填什么」的唯一线索，抄漏一句就等于没对齐。
 */
export interface ProviderCopy {
  id: string
  label: string
  baseUrlPlaceholder: string
  modelPlaceholder: string
  hint: string
  /** 自动补全开关打开时拼在 Base URL 后面的协议路径后缀示例 */
  suffix: string
}

const PROVIDERS: ProviderCopy[] = [
  {
    id: 'openai-completions',
    label: 'OpenAI Completions（/chat/completions）',
    baseUrlPlaceholder: 'https://api.openai.com/v1 或 https://api.deepseek.com',
    modelPlaceholder: 'deepseek-chat / deepseek-reasoner / gpt-...',
    hint:
      '当前接入方式：OpenAI Completions，通用API接入方式，兼容大部分模型。若需要原生图片直传、' +
      '联网搜索等能力，建议切换 Responses API 或 Anthropic API 选项（需查询模型支持的方式）',
    suffix: '/chat/completions'
  },
  {
    id: 'openai-responses',
    label: 'OpenAI Responses（/responses）',
    baseUrlPlaceholder: 'https://api.deepseek.com 或 https://ark.cn-beijing.volces.com/api/v3',
    modelPlaceholder: 'deepseek-v4-flash / deepseek-v4-pro / ep-xxx',
    hint:
      '当前接入方式：OpenAI Responses， 建议支持 Responses API 的模型优先选择此选项，' +
      '以获得原生图片直传、联网搜索等能力',
    suffix: '/responses'
  },
  {
    id: 'anthropic-messages',
    label: 'Anthropic Messages（/messages）',
    baseUrlPlaceholder:
      'https://api.anthropic.com/v1、https://api.deepseek.com/anthropic 或 https://opencode.ai/inference/go',
    modelPlaceholder: 'deepseek-flash / deepseek-v4-pro / claude-...',
    hint:
      '当前接入方式：Anthropic Messages，建议支持 Anthropic API 的模型优先选择此选项，' +
      '以获得原生图片直传、联网搜索等能力',
    suffix: '/v1/messages 或 /anthropic/v1/messages'
  }
]

/** 未知接入方式时退回第一项：面板不能因为一个脏 provider 值就没有占位符与提示 */
export function providerCopy(id: string): ProviderCopy {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]
}

/**
 * 各引擎的搜索提示（原版 getSearchEngineHint() 757-774 行，逐字对齐）。
 * 按引擎 id 分支：引擎目录由主进程 settings:searchEngines 下发（权威表在 core 的 LocalWebSearch）。
 */
export function searchEngineHint(engine: string): string {
  switch (engine) {
    case 'bing':
      return 'Bing 无需 API Key, 直接爬取搜索结果页; 请求失败自动回落 cn.bing.com。'
    case 'tavily':
      return '默认 Base URL: https://api.tavily.com'
    case 'exa':
      return '默认 Base URL: https://api.exa.ai'
    case 'firecrawl':
      return '默认 Base URL: https://api.firecrawl.dev'
    case 'metaso':
      return '密钥在 metaso.cn 开放平台获取, 端点固定为 metaso.cn/api/v1/search。'
    default:
      return '在对应平台获取 API Key 后填入。'
  }
}

/**
 * API Key 的存储说明。措辞必须跟着主进程报上来的真实状态走：
 * 「仅保存在本机」不等于「加密保存」—— 系统没有凭据保险库时它就是明文躺在配置文件里，
 * 这时候写一句漂亮话等于替用户做了一个错的安全假设。解不开的项（换过机器、钥匙串被清空）
 * 也要点名，否则用户只会看到「Key 无效」却不知道该重新填。
 */
export function credentialHint(state: CredentialStateDto | undefined): string {
  if (state === undefined) {
    return '仅保存在本机应用数据目录，不会上传'
  }
  const lost: string =
    state.undecryptable.length > 0
      ? `有几项配置在这台机器上解不开（换过机器或系统钥匙串被清空）：${state.undecryptable.join(
          '、'
        )}，需要重新填写。`
      : ''
  if (!state.available) {
    return (
      lost +
      '注意：本机系统没有可用的凭据保险库，密钥目前明文存在配置文件里（只有这台机器能读到）。' +
      '配好系统的钥匙串/凭据管理器后会自动改为加密保存。'
    )
  }
  return (
    lost +
    '用本机系统的凭据保险库加密保存（与这台机器的登录账户绑定），配置文件里不含明文密钥，也不会上传；换到新机器需要重新填写密钥。'
  )
}

/**
 * 本地联网搜索的说明（对齐原版 SettingsPanel 592-618 的口径，改成桌面端措辞：
 * 原版写「手机直连」，桌面端就是本机直连）。
 */
const SEARCH_INTRO =
  '内置 local_web_search 工具：本机直连搜索引擎或搜索 API，与服务端联网搜索互不影响。' +
  '服务端搜索不可用、无结果，或你明确要求时，才会调用本机通道。'

/**
 * 本地联网搜索配置在偏好里的键名（存在 Preferences 里的一段 JSON）。
 * 与主进程 Constants.LS_KEY_LOCAL_SEARCH_CONFIG 必须是同一个字符串 ——
 * ipc-check 有一条断言按这个键名往返读写，改名漏改一边会被立刻抓到。
 */
const LOCAL_SEARCH_PREF_KEY = 'guncat_local_search_config'

/**
 * 本地联网搜索的可编辑字段。
 * 字段名与 core 的 SearchEngineSettings 一一对应（那份配置由它 parse/toJson），
 * 这里刻意不 import 那个模块：它依赖 `@kit.NetworkKit`，而渲染层的构建里没有 `@kit.*` 别名。
 */
interface SearchDraft {
  engine: string
  maxResults: number
  braveApiKey: string
  tavilyApiKey: string
  tavilyBaseUrl: string
  exaApiKey: string
  exaBaseUrl: string
  metasoApiKey: string
  firecrawlApiKey: string
  firecrawlBaseUrl: string
}

const EMPTY_SEARCH: SearchDraft = {
  engine: 'bing',
  maxResults: 8,
  braveApiKey: '',
  tavilyApiKey: '',
  tavilyBaseUrl: 'https://api.tavily.com',
  exaApiKey: '',
  exaBaseUrl: 'https://api.exa.ai',
  metasoApiKey: '',
  firecrawlApiKey: '',
  firecrawlBaseUrl: 'https://api.firecrawl.dev'
}

function parseSearchDraft(json: string | undefined): SearchDraft {
  if (json === undefined || json.trim() === '') {
    return { ...EMPTY_SEARCH }
  }
  try {
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ...EMPTY_SEARCH }
    }
    return { ...EMPTY_SEARCH, ...(parsed as Partial<SearchDraft>) }
  } catch {
    // JSON 坏了就用默认值 —— 不能让一段坏配置卡住整个设置面板
    return { ...EMPTY_SEARCH }
  }
}

const EMPTY: ApiConfigDto = {
  provider: 'openai-completions',
  baseUrl: '',
  apiKey: '',
  model: '',
  models: [],
  temperature: 0,
  topP: 0,
  maxTokens: 0,
  extraParams: '',
  autoSuffix: true
}

/**
 * 模型清单规整：去空白、去重，并把当前模型补进清单。
 * 与 core 的 ApiConfig.normalizeModels 同一口径；渲染层不 import core 的模型类
 * （那里带着落盘/迁移语义），但两条规则必须一致，否则保存一次就会丢模型。
 */
export function normalizeModelList(models: string[] | undefined, active: string): string[] {
  const result: string[] = []
  for (const raw of models ?? []) {
    const name = String(raw).trim()
    if (name !== '' && !result.includes(name)) {
      result.push(name)
    }
  }
  const current = active.trim()
  if (current !== '' && !result.includes(current)) {
    result.push(current)
  }
  return result
}

/**
 * 保存前的规整（对齐原版 buildConfig() 854-866）：所有字符串 trim 后再落盘。
 * 用户从别处复制粘贴地址/密钥时经常带上首尾空格与换行，直接存下去会让请求
 * 以「看似填了其实无效」的方式失败（URL 带空格、Authorization 头带换行）。
 */
export function normalizeApiConfig(draft: ApiConfigDto): ApiConfigDto {
  const model = draft.model.trim()
  return {
    ...draft,
    provider: draft.provider.trim(),
    baseUrl: draft.baseUrl.trim(),
    apiKey: draft.apiKey.trim(),
    model,
    models: normalizeModelList(draft.models, model),
    extraParams: draft.extraParams.trim()
  }
}

/**
 * 多模态配置的规整（对齐原版 buildMmConfig() 868-879）。
 * 关键差异：Base URL / 模型名**为空时保留默认值**，而不是存空串 ——
 * 主进程 fromMultimodalDto 是直接赋值，空串会盖掉 MultimodalConfig.default() 的
 * 智谱地址与 glm-4.6v-flash，于是「先行解析附件」开启也解析不出任何东西。
 */
export function normalizeMultimodal(draft: MultimodalConfigDto): MultimodalConfigDto {
  const baseUrl = draft.baseUrl.trim()
  const model = draft.model.trim()
  return {
    baseUrl: baseUrl === '' ? Constants.DEFAULT_MM_BASE_URL : baseUrl,
    apiKey: draft.apiKey.trim(),
    model: model === '' ? Constants.DEFAULT_MM_MODEL : model,
    preparseEnabled: draft.preparseEnabled
  }
}

/**
 * 搜索配置的规整：字符串 trim 后整体落盘。
 * Base URL 留空是**允许**的语义（占位符就写着「留空使用默认地址」，
 * core 的 LocalWebSearch.normalizeBaseUrl 会把空串回落到各引擎默认端点），
 * 所以这里只 trim，不替用户填回默认值 —— 填回去反而会覆盖掉引擎侧将来的默认变更。
 */
export function normalizeSearch(search: SearchDraft): SearchDraft {
  return {
    ...search,
    engine: search.engine.trim(),
    braveApiKey: search.braveApiKey.trim(),
    tavilyApiKey: search.tavilyApiKey.trim(),
    tavilyBaseUrl: search.tavilyBaseUrl.trim(),
    exaApiKey: search.exaApiKey.trim(),
    exaBaseUrl: search.exaBaseUrl.trim(),
    metasoApiKey: search.metasoApiKey.trim(),
    firecrawlApiKey: search.firecrawlApiKey.trim(),
    firecrawlBaseUrl: search.firecrawlBaseUrl.trim()
  }
}

export type SettingsSectionId =
  | 'model'
  | 'advanced'
  | 'instruction'
  | 'tier'
  | 'search'
  | 'multimodal'
  | 'autoRead'
  | 'voice'
  | 'shell'
  | 'releaseNotes'
  | 'aigc'
  | 'legal'
  | 'usage'

type SettingsGroupId = 'model' | 'capability' | 'voice' | 'usage' | 'system'

interface SettingsNavItem {
  id: SettingsSectionId
  label: string
  group: SettingsGroupId
  icon: ReactNode
}

const SECTION_LEAD: Record<SettingsSectionId, string> = {
  model: '配置方案、接入方式与可用模型，修改会自动保存。',
  advanced: '采样、输出长度与额外请求参数。留 0 表示交给服务端默认值。',
  instruction: '长期偏好：按生效范围自动附加到系统提示词末尾，只保存在本机，从下一次请求开始生效。',
  tier: '交互模式的能力档位：决定用哪一套智能体提示词与工具面，点选后下一轮对话生效。',
  search: '本机直连搜索引擎或搜索 API，作为服务端联网搜索不可用时的兜底。',
  multimodal: '用独立的多模态模型先行解析附件，再把文本交给主模型。',
  autoRead: '每轮回答生成完成后自动朗读；音色与语速在朗读控制条中调整。',
  voice: '录音转文字使用的 OpenAI 兼容转写接口。',
  shell: '选择 run_command 使用的命令环境；切换只影响之后执行的命令。',
  releaseNotes: '集中查看随应用打包的全部历史版本发布说明，按产品发布顺序从新到旧排列。',
  aigc: 'AI 生成内容标识总开关：默认关闭；开启后只对之后新生成、复制或导出的内容生效。',
  legal: 'AI 生成内容标识说明、第三方组件与随包分发的许可证原文。',
  usage: '查看每日 token、费用与峰谷明细；所有统计都在本机完成。'
}

/**
 * 手机宽度下设置页改成「一级列表 → 二级详情」。
 * 用 matchMedia 与 mobile.css 共用 860px 断点，避免 JS 与样式各判一次导致错位。
 */
function useCompactSettings(): boolean {
  const [compact, setCompact] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 860px)').matches
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const query = window.matchMedia('(max-width: 860px)')
    const update = (): void => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return compact
}

/** 统一的设置卡片：标题、说明与一组相关字段。 */
function SettingsCard(props: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="settings-card">
      <header className="settings-card__head">
        <h3>{props.title}</h3>
        {props.description !== undefined ? <p>{props.description}</p> : null}
      </header>
      <div className="settings-card__body">{props.children}</div>
    </section>
  )
}

/** 设置页开关：整行可点，视觉上是移动端常见的滑动开关。 */
function SettingsToggle(props: {
  title: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="settings-toggle">
      <span className="settings-toggle__text">
        <strong>{props.title}</strong>
        {props.description !== undefined ? <small>{props.description}</small> : null}
      </span>
      <input
        className="settings-toggle__input"
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span className="settings-toggle__track" aria-hidden="true" />
    </label>
  )
}

/** 提示块：用于接入方式、搜索、语音等需要解释但不该抢字段注意力的说明。 */
function SettingsNotice(props: { children: ReactNode }) {
  return (
    <div className="settings-notice">
      <span className="settings-notice__icon" aria-hidden="true">
        <IconInfo size={16} />
      </span>
      <div>{props.children}</div>
    </div>
  )
}

export interface SettingsPageProps {
  /**
   * 覆盖「是否打开」。平时不传，由 store 的 settingsOpen 决定。
   * 之所以提成 props：SSR 断言里 zustand 只会读到初始状态（settingsOpen=false），
   * 页面会整块不渲染，无头环境就钉不住首帧口径。
   */
  open?: boolean
  /** 覆盖手机布局判定，只用于 SSR/预览：无头环境没有 matchMedia。 */
  compact?: boolean
  /**
   * 以下 overwrite 只用于 SSR / 预览：应用内这些状态由 SettingsPage 自己管理，
   * 并且每次进入设置都从「模型配置」开始；无头渲染没有 useEffect / 点击，
   * 提成 props 才能钉住「窄屏模型配置页右上角有配置指引」「二级子页首帧」等形态。
   */
  initialSection?: SettingsSectionId
  initialDetailOpen?: boolean
  initialGuideOpen?: boolean
  initialReleaseFile?: string
  initialLegalView?: LegalViewState
}

export function SettingsPage({
  open: openOverride,
  compact: compactOverride,
  initialSection,
  initialDetailOpen,
  initialGuideOpen,
  initialReleaseFile,
  initialLegalView
}: SettingsPageProps = {}) {
  const storeOpen = useStore((s) => s.settingsOpen)
  const open = openOverride ?? storeOpen
  const openSettings = useStore((s) => s.openSettings)
  const openUsage = useStore((s) => s.openUsage)
  const settings = useStore((s) => s.settings)
  const reloadSettings = useStore((s) => s.reloadSettings)
  const pushNotice = useStore((s) => s.pushNotice)
  // 交互模式「能力调度」档位：列表选中态直接跟 store 走，点击只调 action，
  // 不在组件里另存一份 —— 切档要同时改思考强度，两处各存一份必然对不上。
  const interactiveTier = useStore((s) => s.interactiveTier)
  const setInteractiveTier = useStore((s) => s.setInteractiveTier)
  // 自动朗读的状态与开关都在 speechStore 里（持久化到 reader_enabled），
  // 这里只是把它接到设置页上，避免两处各存一份偏好。
  const autoRead = useSpeech((s) => s.autoRead)
  const setAutoRead = useSpeech((s) => s.setAutoRead)

  const detectedCompact = useCompactSettings()
  const compact = compactOverride ?? detectedCompact
  const [section, setSection] = useState<SettingsSectionId>(initialSection ?? 'model')
  // 手机端一级列表 / 二级详情的切换；桌面端两项同时显示，这个值不参与布局。
  const [detailOpen, setDetailOpen] = useState(initialDetailOpen ?? false)
  // 8.0 设置子页：DeepSeek 配置指引（挂在模型配置内）、更新日志详情、合规与许可内部视图。
  // 三者都由 SettingsPage 持有，顶栏标题与返回键（goBack）共用同一份状态。
  const [guideOpen, setGuideOpen] = useState(initialGuideOpen ?? false)
  const [releaseFile, setReleaseFile] = useState(initialReleaseFile ?? '')
  const [legalView, setLegalView] = useState<LegalViewState>(
    initialLegalView ?? { view: 'home' }
  )
  // AI生成标识总开关（渲染层 aigcState；默认关闭，升级后也保持关闭）
  const aigcMarkEnabled = useAigcMarkEnabled()
  const [draft, setDraft] = useState<ApiConfigDto>(EMPTY)
  const [mmBaseUrl, setMmBaseUrl] = useState('')
  const [mmApiKey, setMmApiKey] = useState('')
  const [mmModel, setMmModel] = useState('')
  const [mmPreparse, setMmPreparse] = useState(false)
  const [asrBaseUrl, setAsrBaseUrl] = useState('')
  const [asrApiKey, setAsrApiKey] = useState('')
  const [asrModel, setAsrModel] = useState('')
  const [search, setSearch] = useState<SearchDraft>(EMPTY_SEARCH)
  const [engines, setEngines] = useState<SearchEngineDto[]>([])
  const [profileName, setProfileName] = useState('')
  // 模型管理器的新模型输入框（不直接进 draft：未点「添加」前不算配置的一部分）
  const [newModel, setNewModel] = useState('')
  // 终端后端只在 Android 上有得选（window.GuncatShell 存在时）；桌面端整块不渲染
  const [shellBack, setShellBack] = useState<ShellBackend>('bundled')
  const [shell, setShell] = useState<ShellInfo | null>(null)
  // 二级菜单没有保存按钮：字段改动后短延迟落盘，离开设置页时再冲刷一次。
  const dirtyRef = useRef(false)
  const saveTimerRef = useRef<number | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())
  const flushRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    if (!open) {
      return
    }
    const loaded = settings?.apiConfig
    setDraft(
      loaded === null || loaded === undefined
        ? { ...EMPTY }
        : { ...loaded, models: normalizeModelList(loaded.models, loaded.model) }
    )
    setNewModel('')
    setMmBaseUrl(settings?.multimodalConfig.baseUrl ?? '')
    setMmApiKey(settings?.multimodalConfig.apiKey ?? '')
    setMmModel(settings?.multimodalConfig.model ?? '')
    setMmPreparse(settings?.multimodalConfig.preparseEnabled ?? false)
    setAsrBaseUrl(settings?.prefs?.asr_baseUrl ?? '')
    setAsrApiKey(settings?.prefs?.asr_apiKey ?? '')
    setAsrModel(settings?.prefs?.asr_model ?? '')
    setSearch(parseSearchDraft(settings?.prefs?.[LOCAL_SEARCH_PREF_KEY]))
    const current = (settings?.apiProfiles ?? []).find(
      (p) => p.id === settings?.currentApiProfileId
    )
    setProfileName(current?.name ?? '')
    setShellBack(shellBackend())
    setShell(shellInfo())
    // 引擎目录来自主进程（单一事实来源在 core 的 LocalWebSearch）
    void window.guncat.settings
      .searchEngines()
      .then(setEngines)
      .catch(() => setEngines([]))
  }, [open, settings])

  // 每次进入设置页都从「模型配置」开始，不把上次停留的选项带进新一次配置。
  useEffect(() => {
    if (open) {
      setSection('model')
      setDetailOpen(false)
      setGuideOpen(false)
      setReleaseFile('')
      setLegalView({ view: 'home' })
    }
  }, [open])

  // 首次安装内置终端要解压 90MB+，设置页开着时轮询进度；就绪后自动停
  useEffect(() => {
    if (!open || !shellBridgeAvailable() || shell?.bundledReady === true) {
      return
    }
    const timer = window.setInterval(() => setShell(shellInfo()), 1200)
    return () => window.clearInterval(timer)
  }, [open, shell?.bundledReady])

  /** 文本字段用防抖：连续输入只在停顿后落盘一次，但不延迟到离开页面。 */
  function scheduleSave(): void {
    dirtyRef.current = true
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null
      void flushRef.current()
    }, 350)
  }

  /**
   * 把当前二级菜单里的改动写回主进程。
   * 不调用 reloadSettings：那会把正在输入的模型名清空，也会让光标跳动；
   * 离开设置页时再统一重新读取，顶栏的配置名与模型随之更新。
   */
  async function flushSave(): Promise<void> {
    if (!dirtyRef.current) {
      await saveChainRef.current
      return
    }
    dirtyRef.current = false
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    const snapshot = {
      name: profileName.trim(),
      config: normalizeApiConfig(draft),
      multimodal: normalizeMultimodal({
        baseUrl: mmBaseUrl,
        apiKey: mmApiKey,
        model: mmModel,
        preparseEnabled: mmPreparse
      }),
      asrBaseUrl: asrBaseUrl.trim(),
      asrApiKey: asrApiKey.trim(),
      asrModel: asrModel.trim(),
      search: normalizeSearch(search)
    }
    const task = saveChainRef.current
      .then(async () => {
        // 方案是名称 / API 配置 / 多模态配置的共同归属，必须一次写入。
        await window.guncat.settings.saveCurrentApiProfile(
          snapshot.name,
          snapshot.config,
          snapshot.multimodal
        )
        await window.guncat.settings.saveString('asr_baseUrl', snapshot.asrBaseUrl)
        await window.guncat.settings.saveString('asr_apiKey', snapshot.asrApiKey)
        await window.guncat.settings.saveString('asr_model', snapshot.asrModel)
        await window.guncat.settings.saveString(
          LOCAL_SEARCH_PREF_KEY,
          JSON.stringify(snapshot.search)
        )
      })
      .catch((e) => {
        dirtyRef.current = true
        pushNotice('error', `保存失败：${String(e)}`)
      })
    saveChainRef.current = task
    await task
  }

  // 定时器与离开前的冲刷都必须拿到最新一次渲染的 flushSave。
  useEffect(() => {
    flushRef.current = flushSave
  })

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
      }
      void flushRef.current()
    }
  }, [])

  if (!open) {
    return null
  }

  const profiles = settings?.apiProfiles ?? []
  const shellAvailable = shellBridgeAvailable()

  /** 切换配置方案：主进程会把该方案写回运行时生效的配置，这里只要重新读一次设置 */
  async function switchProfile(profileId: string): Promise<void> {
    if (profileId === settings?.currentApiProfileId) {
      return
    }
    try {
      // 切换前先冲刷当前方案的未落盘改动，否则刚改的配置名/模型会留在内存里。
      await flushSave()
      await window.guncat.settings.selectApiProfile(profileId)
      await reloadSettings()
    } catch (e) {
      pushNotice('error', `切换配置方案失败：${String(e)}`)
    }
  }

  async function addProfile(): Promise<void> {
    try {
      // 新方案会复制当前方案的内容，复制前先确保当前改动已经落盘。
      await flushSave()
      await window.guncat.settings.addApiProfile()
      await reloadSettings()
      pushNotice('info', '已新建配置方案，改名后会自动保存')
    } catch (e) {
      pushNotice('error', `新建配置方案失败：${String(e)}`)
    }
  }

  async function removeProfile(): Promise<void> {
    if (profiles.length <= 1) {
      pushNotice('warn', '至少要保留一个配置方案')
      return
    }
    const currentId = settings?.currentApiProfileId ?? ''
    if (currentId === '') {
      return
    }
    try {
      await window.guncat.settings.deleteApiProfile(currentId)
      await reloadSettings()
      pushNotice('info', '已删除当前配置方案')
    } catch (e) {
      pushNotice('error', `删除配置方案失败：${String(e)}`)
    }
  }

  function update<K extends keyof ApiConfigDto>(key: K, value: ApiConfigDto[K]): void {
    setDraft((d) => ({ ...d, [key]: value }))
    scheduleSave()
  }

  /** 添加模型并立刻设为当前模型（用户的下一步通常就是用它） */
  function addModel(): void {
    const name = newModel.trim()
    if (name === '') {
      return
    }
    setDraft((d) => ({
      ...d,
      models: normalizeModelList([...d.models, name], name),
      model: name
    }))
    setNewModel('')
    scheduleSave()
  }

  /** 删除模型；删掉的正好是当前模型时退到清单里的第一个，没有就留空 */
  function removeModel(name: string): void {
    setDraft((d) => {
      const models = d.models.filter((item) => item !== name)
      return {
        ...d,
        models,
        model: d.model === name ? (models[0] ?? '') : d.model
      }
    })
    scheduleSave()
  }

  /** 切换终端后端：立刻写同步存储（下一条命令就生效），同时落进设置偏好 */
  function chooseShellBackend(choice: ShellBackend): void {
    setShellBack(choice)
    setShellBackend(choice)
    void window.guncat.settings.saveString('shell_backend', choice)
  }

  function refreshShell(): void {
    setShell(shellInfo())
  }

  function updateSearch<K extends keyof SearchDraft>(key: K, value: SearchDraft[K]): void {
    setSearch((s) => ({ ...s, [key]: value }))
    scheduleSave()
  }

  /** 当前引擎的 Key 落在哪个字段上（与原版 SettingsPanel 的 apiKeyForEngine 同口径） */
  function searchKeyField(engine: string): keyof SearchDraft | '' {
    switch (engine) {
      case 'brave':
        return 'braveApiKey'
      case 'tavily':
        return 'tavilyApiKey'
      case 'exa':
        return 'exaApiKey'
      case 'metaso':
        return 'metasoApiKey'
      case 'firecrawl':
        return 'firecrawlApiKey'
      default:
        return ''
    }
  }

  function searchBaseUrlField(engine: string): keyof SearchDraft | '' {
    switch (engine) {
      case 'tavily':
        return 'tavilyBaseUrl'
      case 'exa':
        return 'exaBaseUrl'
      case 'firecrawl':
        return 'firecrawlBaseUrl'
      default:
        return ''
    }
  }

  /** 离开设置页：先冲刷自动保存队列，再重新读取设置，让顶栏配置名/模型同步。 */
  function leaveSettings(): void {
    void flushSave().then(() => reloadSettings())
    openSettings(false)
  }

  /**
   * 返回键分层（与现有二级页一致：先退子视图，再退列表，最后才离开设置）：
   *   1. 配置指引 → 回到模型配置；
   *   2. 更新日志详情 → 回到更新日志列表；
   *   3. 合规与许可内部视图 → 回到上一级视图 / 首页；
   *   4. 手机端二级详情 → 回到一级列表；
   *   5. 一级列表 / 桌面设置 → 离开设置页。
   */
  function goBack(): void {
    if (section === 'model' && guideOpen) {
      setGuideOpen(false)
      return
    }
    if (section === 'releaseNotes' && releaseFile !== '') {
      setReleaseFile('')
      return
    }
    if (section === 'legal') {
      const parent = legalParentView(legalView)
      if (parent !== null) {
        setLegalView(parent)
        return
      }
    }
    if (compact && detailOpen) {
      setDetailOpen(false)
      return
    }
    leaveSettings()
  }

  function openSection(id: SettingsSectionId): void {
    setSection(id)
    setDetailOpen(true)
    // 切到别的设置项时收起上一项的子视图，下次点进来从列表 / 首页开始
    setGuideOpen(false)
    setReleaseFile('')
    setLegalView({ view: 'home' })
  }

  /** 模型配置右上角「配置指引」：在同一个设置页内打开 DeepSeek 配置指引子页 */
  function openGuide(): void {
    setSection('model')
    setDetailOpen(true)
    setGuideOpen(true)
  }

  /** AI生成标识开关：落盘 + 即时更新渲染层状态；失败时提示并保持原值 */
  function toggleAigcMark(enabled: boolean): void {
    void setAigcMarkEnabled(enabled).catch((e: unknown) => {
      pushNotice('error', `保存 AI生成标识 设置失败：${String(e)}`)
    })
  }

  const provider = providerCopy(draft.provider)
  const keyField = searchKeyField(search.engine)
  const baseUrlField = searchBaseUrlField(search.engine)
  // OpenCode 网关（含 Go 套餐）要求 x-opencode-session；这里只负责把规则说清楚，
  // 真正补头由主进程的 LLMProtocol 统一做（聊天 / 工作流 / 自动审查 / 附件上传都走它）。
  const isOpencode = /^https?:\/\/opencode\.ai\/inference(?:\/|$)/i.test(draft.baseUrl.trim())

  function providerShort(id: string): string {
    return providerCopy(id).label.replace(/（.*$/, '').trim()
  }

  /** 一级列表右侧的摘要：展示当前配置的关键状态，而不是重复固定的副标题。 */
  function navDetail(item: SettingsNavItem): string {
    switch (item.id) {
      case 'model': {
        const current = profiles.find((p) => p.id === settings?.currentApiProfileId)
        const name = current?.id === settings?.currentApiProfileId
          ? profileName.trim() || current?.name || '未命名配置'
          : current?.name || '未命名配置'
        const model = current?.config.model || current?.config.models?.[0] || '未配置模型'
        return `${name} · ${model}`
      }
      case 'advanced': {
        const parts: string[] = []
        if (draft.temperature > 0) parts.push(`Temperature ${draft.temperature}`)
        if (draft.topP > 0) parts.push(`Top P ${draft.topP}`)
        if (draft.maxTokens > 0) parts.push(`上限 ${draft.maxTokens} Token`)
        if (draft.extraParams.trim() !== '') parts.push('额外参数')
        return parts.length === 0 ? '使用模型默认参数' : parts.join(' · ')
      }
      case 'tier': {
        const tier = InteractiveTiers.byId(interactiveTier)
        return `${tier.name} · ${tier.tagline}`
      }
      case 'instruction': {
        // 入口摘要跟持久化列表走：新建 / 编辑 / 删除 / 逐条开关后 reloadSettings 会带着
        // 新 settings 重新渲染设置页；有停用条目时摘要改为「已开启 N 条」（对齐鸿蒙版）。
        const items = PersonalInstruction.parseList(
          settings?.prefs?.[Constants.LS_KEY_PERSONAL_INSTRUCTIONS] ?? ''
        )
        return instructionListSummary(items)
      }
      case 'search': {
        const engineLabel =
          engines.find((engine) => engine.id === search.engine)?.label ?? search.engine
        return `${engineLabel} · 每次 ${search.maxResults} 条`
      }
      case 'multimodal':
        return mmPreparse ? '已开启 · 附件先行解析' : '已关闭 · 附件直传主模型'
      case 'autoRead':
        return autoRead ? '已开启 · 每轮回答自动播报' : '已关闭 · 手动朗读'
      case 'voice':
        if (asrModel.trim() !== '') return `转写模型 ${asrModel.trim()}`
        if (asrBaseUrl.trim() !== '' || asrApiKey.trim() !== '') return '已单独配置转写接口'
        return '未单独配置 · 复用多模态解析'
      case 'shell':
        return shellBack === 'bundled'
          ? '内置终端 · Termux 用户态'
          : '系统 Shell · /system/bin/sh'
      case 'releaseNotes':
        return `${RELEASE_NOTES.length} 篇 · 按发布顺序从新到旧`
      case 'aigc':
        return aigcMarkEnabled ? '已开启' : '已关闭'
      case 'legal':
        return 'AI 生成内容标识 · 第三方组件与许可'
      case 'usage':
        return '每日 Token 与费用 · 本地统计'
    }
  }

  const navItems: SettingsNavItem[] = [
    { id: 'model', label: '模型配置', group: 'model', icon: <IconBrain size={22} /> },
    { id: 'advanced', label: '高级参数', group: 'model', icon: <IconSettings size={22} /> },
    // 能力分组里个性化指令放第一行（与鸿蒙版 SettingsPage 的「能力 → 个性化指令」位置一致）
    {
      id: 'instruction',
      label: '个性化指令',
      group: 'capability',
      icon: <IconPersonalInstruction size={22} />
    },
    { id: 'tier', label: '能力调度', group: 'capability', icon: <IconStar size={22} /> },
    { id: 'search', label: '本地联网搜索', group: 'capability', icon: <IconGlobe size={22} /> },
    { id: 'multimodal', label: '多模态解析', group: 'capability', icon: <IconImage size={22} /> },
    { id: 'autoRead', label: '自动朗读', group: 'voice', icon: <IconSpeaker size={22} /> },
    { id: 'voice', label: '语音输入', group: 'voice', icon: <IconMic size={22} /> },
    { id: 'usage', label: '用量与成本', group: 'usage', icon: <IconChart size={22} /> }
  ]
  // 系统分组：更新日志 / AI生成标识 / 合规与许可所有端可见；终端执行只在 Android 有桥时出现
  navItems.push(
    {
      id: 'releaseNotes',
      label: '更新日志',
      group: 'system',
      icon: <IconBook size={22} />
    },
    {
      id: 'aigc',
      label: 'AI生成标识',
      group: 'system',
      icon: <IconSparkle size={22} />
    },
    {
      id: 'legal',
      label: '合规与许可',
      group: 'system',
      icon: <IconShield size={22} />
    }
  )
  if (shellAvailable) {
    navItems.push({
      id: 'shell',
      label: '终端执行',
      group: 'system',
      icon: <IconCode size={22} />
    })
  }

  const allGroups: Array<{ id: SettingsGroupId; title: string; items: SettingsNavItem[] }> = [
    { id: 'model', title: '模型', items: navItems.filter((item) => item.group === 'model') },
    { id: 'capability', title: '能力', items: navItems.filter((item) => item.group === 'capability') },
    { id: 'voice', title: '声音', items: navItems.filter((item) => item.group === 'voice') },
    { id: 'usage', title: '用量', items: navItems.filter((item) => item.group === 'usage') },
    { id: 'system', title: '系统', items: navItems.filter((item) => item.group === 'system') }
  ]
  const navGroups = allGroups.filter((group) => group.items.length > 0)

  const activeSection = navItems.some((item) => item.id === section) ? section : 'model'
  const activeItem = navItems.find((item) => item.id === activeSection) ?? navItems[0]

  // 设置内部子页：标题与返回键都跟着当前子视图走，外层仍是同一个设置页
  const currentRelease =
    releaseFile === '' ? null : RELEASE_NOTES.find((item) => item.file === releaseFile) ?? null
  const guideActive = activeSection === 'model' && guideOpen
  const releaseDetail = activeSection === 'releaseNotes' && releaseFile !== ''
  const legalSub = activeSection === 'legal' && legalView.view !== 'home'
  const subviewTitle = guideActive
    ? 'DeepSeek 配置指引'
    : releaseDetail
      ? currentRelease?.title ?? '发布说明'
      : legalSub
        ? legalTitleOf(legalView)
        : ''
  const headerTitle = subviewTitle !== '' ? subviewTitle : compact && detailOpen ? activeItem.label : '设置'
  const headerHint =
    compact || subviewTitle !== ''
      ? ''
      : '按模块管理模型、搜索、语音与执行环境，修改自动保存'
  const hidePaneHead = guideActive || releaseDetail || legalSub
  // 返回键的 title / aria-label 与实际动作一致：先退子视图，再退列表，最后离开设置
  const backLabel = guideActive
    ? '返回模型配置'
    : releaseDetail
      ? '返回更新日志'
      : legalSub
        ? legalBackLabel(legalView)
        : compact && detailOpen
          ? '返回设置列表'
          : '返回'
  const showNav = !compact || !detailOpen
  const showPane = !compact || detailOpen

  return (
    <div
      className="settings-page"
      data-detail={compact ? detailOpen : true}
      aria-label="设置"
    >
      <header className="settings-page__head">
        <button
          type="button"
          className="icon-btn settings-page__back"
          title={backLabel}
          aria-label={backLabel}
          onClick={goBack}
        >
          <IconArrowLeft size={22} />
        </button>
        <div className="settings-page__heading">
          <strong>{headerTitle}</strong>
          {headerHint !== '' ? <span>{headerHint}</span> : null}
        </div>
        {compact && detailOpen && activeSection === 'model' && !guideOpen ? (
          <button type="button" className="settings-extra-head-action" onClick={openGuide}>
            <IconBook size={16} />
            配置指引
          </button>
        ) : null}
      </header>

      <div className="settings-page__body" data-detail={compact ? detailOpen : true}>
        {showNav ? (
          <nav className="settings-nav" aria-label="设置选项">
            {navGroups.map((group) => (
              <div className="settings-nav__group" key={group.id}>
                <div className="settings-nav__group-title">{group.title}</div>
                <div className="settings-nav__group-card">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="settings-nav__item"
                      data-active={!compact && item.id === activeSection}
                      aria-current={!compact && item.id === activeSection ? 'page' : undefined}
                      onClick={() => {
                        if (item.id === 'usage') {
                          openUsage(true)
                          return
                        }
                        openSection(item.id)
                      }}
                    >
                      <span className="settings-nav__icon">{item.icon}</span>
                      <span className="settings-nav__text">
                        <span>{item.label}</span>
                        <small>{navDetail(item)}</small>
                      </span>
                      <span className="settings-nav__go" aria-hidden="true">
                        <IconChevronRight size={18} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p className="settings-nav__footnote">修改后自动保存，配置仅存储在本机</p>
          </nav>
        ) : null}

        {showPane ? (
          <div className="settings-pane" key={activeSection}>
            <div className="settings-pane__inner">
              {hidePaneHead || compact ? null : (
                <header className="settings-pane__head settings-extra-pane-head">
                  <div className="settings-extra-pane-head__text">
                    <h2>{activeItem.label}</h2>
                    <p>{SECTION_LEAD[activeSection]}</p>
                  </div>
                  {activeSection === 'model' && !guideOpen ? (
                    <button
                      type="button"
                      className="settings-extra-head-action"
                      onClick={openGuide}
                    >
                      <IconBook size={16} />
                      配置指引
                    </button>
                  ) : null}
                </header>
              )}

            {activeSection === 'model' ? (
              guideOpen ? (
                <DeepSeekGuidePage />
              ) : (
              <>
                {/* 配置方案：可以并存多套 API 配置并在其间一键切换，出错时也能两套轮流试。 */}
                <SettingsCard
                  title="配置方案"
                  description="可以并存多套 API 配置，并在其间一键切换；新建方案会复制当前方案的内容。"
                >
                  <div className="settings-option-list" role="radiogroup" aria-label="配置方案">
                    {profiles.length === 0 ? (
                      <div className="settings-option-empty">还没有配置方案</div>
                    ) : (
                      profiles.map((p) => {
                        const active = p.id === settings?.currentApiProfileId
                        const model = p.config.model || p.config.models?.[0] || ''
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className="settings-option"
                            data-active={active}
                            role="radio"
                            aria-checked={active}
                            onClick={() => void switchProfile(p.id)}
                          >
                            <span className="settings-option__mark">
                              {active ? <IconCheck size={14} /> : null}
                            </span>
                            <span className="settings-option__text">
                              <strong>{p.name || '未命名配置'}</strong>
                              <small>
                                {providerShort(p.config.provider)}
                                {model !== '' ? ` · ${model}` : ' · 未配置模型'}
                              </small>
                            </span>
                            {p.config.apiKey.trim() === '' ? (
                              <span className="settings-option__badge">未配置 Key</span>
                            ) : null}
                          </button>
                        )
                      })
                    )}
                  </div>
                  <button
                    type="button"
                    className="settings-option-add"
                    onClick={() => void addProfile()}
                  >
                    <IconPlus size={16} />
                    新建配置
                  </button>
                </SettingsCard>

                <SettingsCard
                  title="配置名称"
                  description="用于在模型选择器中区分不同的配置方案。"
                >
                  <div className="field">
                    <input
                      value={profileName}
                      placeholder="未命名配置"
                      aria-label="配置名称"
                      onChange={(e) => {
                        setProfileName(e.target.value)
                        scheduleSave()
                      }}
                    />
                  </div>
                </SettingsCard>

                <SettingsCard
                  title="接入与密钥"
                  description="按服务商支持的能力选择协议，并填写对应的服务地址与密钥。"
                >
                  <div className="field">
                    <label>接入协议</label>
                    <Picker
                      variant="field"
                      ariaLabel="选择接入方式"
                      value={draft.provider}
                      options={PROVIDERS.map((p) => ({ value: p.id, label: p.label }))}
                      onChange={(value) => update('provider', value)}
                    />
                  </div>

                  <div className="field">
                    <label>Base URL</label>
                    <input
                      value={draft.baseUrl}
                      placeholder={provider.baseUrlPlaceholder}
                      onChange={(e) => update('baseUrl', e.target.value)}
                    />
                  </div>

                  {isOpencode ? (
                    <SettingsNotice>
                      OpenCode 网关会自动附带 <code>x-opencode-session</code>，无需手动填写。
                      Go 套餐地址为 <code>https://opencode.ai/inference/go</code>；同一个方案只能用一种协议。
                      deepseek-v4.1-flash 仅支持 Anthropic Messages 与 OpenAI Responses，当前按
                      「{provider.label}」发请求。
                    </SettingsNotice>
                  ) : null}

                  {/* 协议路径后缀补全开关：自建网关/代理常需要关掉它 */}
                  <SettingsToggle
                    title="自动补全 API 路径"
                    description={
                      draft.autoSuffix
                        ? `开启后按接入方式自动拼接路径后缀（如 ${provider.suffix}）`
                        : '关闭后严格按上面填写的 Base URL 发起请求，适合非标准路径的自建网关/代理'
                    }
                    checked={draft.autoSuffix}
                    onChange={(checked) => update('autoSuffix', checked)}
                  />

                  <div className="field settings-field--separated">
                    <label>API Key</label>
                    <input
                      type="password"
                      value={draft.apiKey}
                      placeholder="sk-…"
                      onChange={(e) => update('apiKey', e.target.value)}
                    />
                    <div className="field__hint">{credentialHint(settings?.credentialState)}</div>
                  </div>
                </SettingsCard>

                {/* 一个服务商多个模型：Base URL / Key 只配一次，模型之间点一下就切换 */}
                <SettingsCard
                  title="模型"
                  description="同一服务商的多个模型共用上面的地址与 Key，点选即切换当前模型。"
                >
                  <div className="settings-option-list" role="radiogroup" aria-label="模型列表">
                    {draft.models.length === 0 ? (
                      <div className="settings-option-empty">还没有模型，先在下面添加一个</div>
                    ) : (
                      draft.models.map((name) => {
                        const active = name === draft.model
                        return (
                          <div className="settings-option" data-active={active} key={name}>
                            <button
                              type="button"
                              className="settings-option__main"
                              role="radio"
                              aria-checked={active}
                              title={active ? '当前模型' : `切换到 ${name}`}
                              onClick={() => update('model', name)}
                            >
                              <span className="settings-option__mark">
                                {active ? <IconCheck size={14} /> : null}
                              </span>
                              <span className="settings-option__text">
                                <strong>{name}</strong>
                                {active ? <small>当前模型</small> : null}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="icon-btn settings-option__action"
                              title={`删除模型 ${name}`}
                              onClick={() => removeModel(name)}
                            >
                              <IconTrash size={15} />
                            </button>
                          </div>
                        )
                      })
                    )}
                  </div>
                  <div className="settings-model-add">
                    <input
                      value={newModel}
                      placeholder={provider.modelPlaceholder}
                      aria-label="要添加的模型名称"
                      onChange={(e) => setNewModel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addModel()
                        }
                      }}
                    />
                    <button
                      className="btn btn--primary"
                      onClick={addModel}
                      disabled={newModel.trim() === ''}
                    >
                      添加
                    </button>
                  </div>
                </SettingsCard>

                {/* 接入方式说明（原版 getHint() 828-839 的三段文案，随接入方式变化）。 */}
                <SettingsNotice>{provider.hint}</SettingsNotice>

                <button
                  type="button"
                  className="settings-danger"
                  disabled={profiles.length <= 1}
                  title={profiles.length <= 1 ? '至少要保留一个配置方案' : '删除当前配置方案'}
                  onClick={() => void removeProfile()}
                >
                  <IconTrash size={15} />
                  删除当前配置
                </button>
              </>
              )
            ) : null}

            {activeSection === 'advanced' ? (
              <>
                <SettingsCard
                  title="采样参数"
                  description="数值越低回答越确定，越高越随机；0 表示使用服务端默认值。"
                >
                  <div className="field field--row">
                    <div>
                      <label>Temperature（0 = 用服务端默认）</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="2"
                        value={draft.temperature}
                        onChange={(e) => update('temperature', Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label>Top P（0 = 用服务端默认）</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={draft.topP}
                        onChange={(e) => update('topP', Number(e.target.value))}
                      />
                    </div>
                  </div>
                </SettingsCard>

                <SettingsCard
                  title="输出与请求"
                  description="限制单次回答长度，或为特定服务商追加请求参数。"
                >
                  <div className="field">
                    <label>最大输出 Token（0 = 用服务端默认）</label>
                    <input
                      type="number"
                      min="0"
                      value={draft.maxTokens}
                      onChange={(e) => update('maxTokens', Number(e.target.value))}
                    />
                  </div>

                  <div className="field">
                    <label>额外请求参数（JSON）</label>
                    <textarea
                      rows={3}
                      value={draft.extraParams}
                      placeholder='{"presence_penalty": 0, "frequency_penalty": 0}'
                      onChange={(e) => update('extraParams', e.target.value)}
                    />
                    <div className="field__hint">
                      会合并到请求体中, 适合自定义 provider 专属参数。
                    </div>
                  </div>
                </SettingsCard>
              </>
            ) : null}

            {/*
              个性化指令：这里只渲染列表 / 空态，列表项点击由 panel 调
              store.openInstructionEditor(id)；新建与编辑都在独立的全屏编辑页里完成，
              编辑页关闭后（settingsOpen 保持 true）自然回到这段详情。
            */}
            {activeSection === 'instruction' ? <PersonalInstructionsPanel /> : null}

            {/*
              交互模式 · 能力调度：九档一律从 InteractiveTiers.ALL 生成（页面上不手写重复数组，
              增删档位只改 core 一处）。选中态跟 store.interactiveTier 走，点击交给 action
              统一处理「持久化偏好 + 同步推荐思考强度」，主进程下一轮 runWork 才读这个偏好，
              所以切档是下一轮生效，不需要重开会话。
            */}
            {activeSection === 'tier' ? (
              <>
                <SettingsCard
                  title="档位 · 交互模式"
                  description="九档由轻到重排列，主体提示词移植自聊天引擎的成熟智能体；点选即切换，偏好自动保存。"
                >
                  <div
                    className="settings-option-list settings-option-list--tier"
                    role="radiogroup"
                    aria-label="交互模式能力档位"
                  >
                    {InteractiveTiers.ALL.map((tier) => {
                      const active = tier.id === interactiveTier
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          className="settings-option settings-option--tier"
                          data-active={active}
                          role="radio"
                          aria-checked={active}
                          onClick={() => void setInteractiveTier(tier.id)}
                        >
                          <span className="settings-option__mark">
                            {active ? <IconCheck size={14} /> : null}
                          </span>
                          {/* 通用单选行的小字是单行省略；档位说明是 2~3 句长文本，
                              这里用 --tier 修饰类 + settings-tier__desc 让它完整换行展示 */}
                          <span className="settings-option__text settings-option__text--tier">
                            <strong>{tier.name}</strong>
                            <small>{tier.tagline}</small>
                            <span className="settings-tier__desc">{tier.description}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </SettingsCard>
              </>
            ) : null}

            {activeSection === 'search' ? (
              <>
                <SettingsNotice>{SEARCH_INTRO}</SettingsNotice>
                <SettingsCard
                  title="搜索通道"
                  description="选择本机直连的搜索通道；不同引擎的密钥与端点各自独立。"
                >
                  <div className="field field--row">
                    <div>
                      <label>搜索引擎</label>
                      <Picker
                        variant="field"
                        ariaLabel="选择搜索引擎"
                        value={search.engine}
                        options={
                          engines.length === 0
                            ? [{ value: search.engine, label: search.engine }]
                            : engines.map((engine) => ({ value: engine.id, label: engine.label }))
                        }
                        onChange={(value) => updateSearch('engine', value)}
                      />
                    </div>
                    <div>
                      <label>单次结果条数</label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={search.maxResults}
                        onChange={(e) => updateSearch('maxResults', Number(e.target.value))}
                      />
                    </div>
                  </div>

                  {keyField !== '' ? (
                    <div className="field">
                      <label>API Key</label>
                      <input
                        type="password"
                        value={String(search[keyField])}
                        placeholder="当前搜索引擎的 API Key"
                        onChange={(e) => updateSearch(keyField, e.target.value)}
                      />
                    </div>
                  ) : null}

                  {baseUrlField !== '' ? (
                    <div className="field">
                      <label>Base URL（可选）</label>
                      <input
                        value={String(search[baseUrlField])}
                        placeholder="留空使用默认地址"
                        onChange={(e) => updateSearch(baseUrlField, e.target.value)}
                      />
                    </div>
                  ) : null}

                  <div className="field__hint">{searchEngineHint(search.engine)}</div>
                </SettingsCard>
              </>
            ) : null}

            {activeSection === 'multimodal' ? (
              <>
                <SettingsCard
                  title="附件解析"
                  description="默认关闭。开启后，图片与文档先交给独立的多模态模型解析，再把文本交给主模型。"
                >
                  <SettingsToggle
                    title="先行解析附件"
                    description={
                      mmPreparse
                        ? '已开启：先由下方独立 API 解析，再将文本交给主模型'
                        : '已关闭：图片和文档将直接传给当前接入方式的主模型'
                    }
                    checked={mmPreparse}
                    onChange={(checked) => {
                      setMmPreparse(checked)
                      scheduleSave()
                    }}
                  />

                  <div className="field__hint settings-field--separated">
                    默认使用 GLM-4.6V-Flash（免费 API，请在智谱官网获取 Key），推荐使用
                    Doubao-Seed-2.0-mini 等轻量多模态模型。
                  </div>
                </SettingsCard>

                {/* 三个字段整组只在「先行解析附件」开启时显示：
                    关闭时它们不参与任何请求，露在外面只会让人以为填了就会生效。 */}
                {mmPreparse ? (
                  <SettingsCard
                    title="解析服务"
                    description="该服务只用于附件解析，与上方主模型配置相互独立。"
                  >
                    <div className="field">
                      <label>Base URL</label>
                      <input
                        value={mmBaseUrl}
                        placeholder="https://open.bigmodel.cn/api/paas/v4"
                        onChange={(e) => {
                          setMmBaseUrl(e.target.value)
                          scheduleSave()
                        }}
                      />
                    </div>
                    <div className="field">
                      <label>API Key</label>
                      <input
                        type="password"
                        value={mmApiKey}
                        placeholder="..."
                        onChange={(e) => {
                          setMmApiKey(e.target.value)
                          scheduleSave()
                        }}
                      />
                    </div>
                    <div className="field">
                      <label>模型名称</label>
                      <input
                        value={mmModel}
                        placeholder="glm-4.6v-flash"
                        onChange={(e) => {
                          setMmModel(e.target.value)
                          scheduleSave()
                        }}
                      />
                    </div>
                  </SettingsCard>
                ) : null}
              </>
            ) : null}

            {activeSection === 'autoRead' ? (
              <SettingsCard
                title="朗读行为"
                description="只在一轮回答生成完成时触发，不影响历史消息。"
              >
                <SettingsToggle
                  title="开启自动朗读"
                  description={
                    autoRead
                      ? '每轮回答生成完会自动念一遍；音色与语速在朗读控制条里调整'
                      : '关闭时不会自动播放，正在朗读的内容也会立刻停下'
                  }
                  checked={autoRead}
                  onChange={setAutoRead}
                />
              </SettingsCard>
            ) : null}

            {activeSection === 'voice' ? (
              <>
                <SettingsNotice>
                  当前版本没有端侧识别可用，走 OpenAI 兼容的 <code>/audio/transcriptions</code>{' '}
                  接口。留空则复用「多模态解析」的地址与 Key。
                </SettingsNotice>
                <SettingsCard
                  title="转写服务"
                  description="三个字段都可留空；留空时按占位提示回落到多模态解析配置。"
                >
                  <div className="field">
                    <label>转写 Base URL（可选）</label>
                    <input
                      value={asrBaseUrl}
                      placeholder={
                        mmBaseUrl !== '' ? `默认复用：${mmBaseUrl}` : 'https://api.openai.com/v1'
                      }
                      onChange={(e) => {
                        setAsrBaseUrl(e.target.value)
                        scheduleSave()
                      }}
                    />
                  </div>
                  <div className="field">
                    <label>转写 API Key（可选）</label>
                    <input
                      type="password"
                      value={asrApiKey}
                      placeholder={mmApiKey !== '' ? '默认复用多模态解析的 Key' : 'sk-…'}
                      onChange={(e) => {
                        setAsrApiKey(e.target.value)
                        scheduleSave()
                      }}
                    />
                  </div>
                  <div className="field">
                    <label>转写模型</label>
                    <input
                      value={asrModel}
                      placeholder="whisper-1"
                      onChange={(e) => {
                        setAsrModel(e.target.value)
                        scheduleSave()
                      }}
                    />
                  </div>
                </SettingsCard>
              </>
            ) : null}

            {activeSection === 'shell' && shellAvailable ? (
              <>
                <SettingsNotice>
                  工作模式里的 <code>run_command</code> 默认走随包内置的 Termux 用户态：
                  bash、coreutils、grep/sed/awk/tar 都可直接使用，不需要另外安装 Termux。
                  命令在会话工作区真实目录里执行，执行前落地、执行后同步回工作区。
                </SettingsNotice>

                <SettingsCard
                  title="执行后端"
                  description="切换后下一条命令生效；两种后端使用同一份工作区镜像。"
                >
                  <div className="settings-option-list" role="radiogroup" aria-label="终端后端">
                    <button
                      type="button"
                      className="settings-option"
                      data-active={shellBack === 'bundled'}
                      role="radio"
                      aria-checked={shellBack === 'bundled'}
                      onClick={() => chooseShellBackend('bundled')}
                    >
                      <span className="settings-option__mark">
                        {shellBack === 'bundled' ? <IconCheck size={14} /> : null}
                      </span>
                      <span className="settings-option__text">
                        <strong>内置终端</strong>
                        <small>随包 Termux 用户态</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="settings-option"
                      data-active={shellBack === 'system'}
                      role="radio"
                      aria-checked={shellBack === 'system'}
                      onClick={() => chooseShellBackend('system')}
                    >
                      <span className="settings-option__mark">
                        {shellBack === 'system' ? <IconCheck size={14} /> : null}
                      </span>
                      <span className="settings-option__text">
                        <strong>系统 Shell</strong>
                        <small>Android 自带 /system/bin/sh</small>
                      </span>
                    </button>
                  </div>

                  <dl className="settings-kv">
                    <div>
                      <dt>内置终端</dt>
                      <dd>
                        {!shell?.bundledSupported
                          ? '当前设备 ABI 不在内置范围（仅 arm64），请改用系统 Shell'
                          : shell?.bundledReady
                            ? '已就绪'
                            : shell?.bundledInstalling
                              ? `首次安装中，已解压 ${shell?.bundledExtracted ?? 0} 个文件`
                              : '未就绪'}
                        {shell?.bundledError ? ` · ${shell.bundledError}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt>系统 Shell</dt>
                      <dd>
                        <code>{shell?.shell || '/system/bin/sh'}</code>
                        {shell?.abi ? ` · ${shell.abi}` : ''}
                        {shell?.error ? ` · ${shell.error}` : ''}
                      </dd>
                    </div>
                  </dl>

                  <div className="settings-actions">
                    <button
                      className="btn"
                      onClick={() => {
                        reinstallBundled()
                        window.setTimeout(refreshShell, 600)
                      }}
                    >
                      <IconRefresh size={15} />
                      重新安装内置终端
                    </button>
                    <button className="btn" onClick={refreshShell}>
                      重新检测
                    </button>
                  </div>

                  {shellBack === 'system' ? (
                    <div className="field__hint">
                      系统 Shell 用的是 Android 自带的 <code>/system/bin/sh</code> 与 toybox，
                      没有 bash 的完整特性，也没有 Python/Node/git；内置终端才带 Termux 的 Linux
                      工具链。切换只影响之后执行的命令。
                    </div>
                  ) : null}
                </SettingsCard>
              </>
            ) : null}

            {activeSection === 'releaseNotes' ? (
              <ReleaseNotesPage
                selectedFile={releaseFile}
                onSelect={(item) => setReleaseFile(item.file)}
                onBack={() => setReleaseFile('')}
              />
            ) : null}

            {activeSection === 'aigc' ? (
              <>
                <SettingsCard
                  title="标识设置"
                  description="总开关默认关闭；开启后界面、复制文本与生成 / 导出的内容会带 AI 生成标识。"
                >
                  <SettingsToggle
                    title="AI生成标识"
                    description={
                      aigcMarkEnabled
                        ? '已开启：界面、复制文本与生成的图片、文档等会带 AI 生成标识；仅影响之后新生成、复制或导出的内容，不追溯修改已有文件。'
                        : '已关闭：界面不显示提示，复制文本与生成的图片、文档等不带 AI 生成标识；开启后仅对之后新生成、复制或导出的内容生效，不追溯修改已有文件。'
                    }
                    checked={aigcMarkEnabled}
                    onChange={toggleAigcMark}
                  />
                </SettingsCard>
                <div className="settings-notice settings-extra-aigc-note">
                  <span className="settings-notice__icon" aria-hidden="true">
                    <IconInfo size={16} />
                  </span>
                  <div>
                    <p>
                      <strong>默认关闭</strong>：新安装与版本更新后都保持关闭，只有你手动打开后才会写入标识。
                    </p>
                    <p>
                      开关只影响之后新生成、复制或导出的内容，不追溯修改已有文件；关闭后，已完成标识的旧内容保持原样。
                    </p>
                    <p>
                      开启时，界面角标、复制文本、Word / PowerPoint / Excel / SVG / PNG 导出与工作区压缩包按规则添加显式或隐式标识；关闭时均不添加。
                    </p>
                  </div>
                </div>
              </>
            ) : null}

            {activeSection === 'legal' ? (
              <LegalPage view={legalView} onNavigate={setLegalView} />
            ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
