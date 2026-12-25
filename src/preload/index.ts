// Preload：只暴露窄接口，渲染进程拿不到 Node 能力。
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { INVOKE, EVENT } from '../ipc/contract'
import type {
  AgentDto,
  ApiConfigDto,
  ApiProfileDto,
  AppInfoDto,
  AppSettingsDto,
  ChatRegenerateRequest,
  ChatSendRequest,
  ConversationDto,
  ConversationSummaryDto,
  GuncatEvent,
  MultimodalConfigDto,
  RendererStage,
  TransferResultDto,
  WorkspaceBinaryDto,
  WorkspaceEntryDto,
  WorkspaceInfoDto,
  WorkspaceManagerExportDto,
  WorkspaceManagerResultDto,
  WorkspaceManagerSpaceDto,
  WorkspaceManagerTextDto,
  WorkspaceManagerUploadDto,
  WorkAnswerRequest,
  WorkRunRequest
} from '../ipc/contract'

const api = {
  settings: {
    load: (): Promise<AppSettingsDto> => ipcRenderer.invoke(INVOKE.settingsLoad),
    saveApiConfig: (dto: ApiConfigDto): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSaveApiConfig, dto),
    saveApiProfiles: (profiles: ApiProfileDto[]): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSaveApiProfiles, profiles),
    /** 配置方案：选中（会同时把该方案写回运行时生效的配置） */
    selectApiProfile: (profileId: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSelectApiProfile, profileId),
    /** 配置方案：在同一方案内切换当前模型（一个服务商多个模型） */
    selectApiProfileModel: (profileId: string, model: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSelectApiProfileModel, profileId, model),
    /** 配置方案：新建（复制当前配置，返回新方案） */
    addApiProfile: (): Promise<ApiProfileDto> => ipcRenderer.invoke(INVOKE.settingsAddApiProfile),
    /** 配置方案：删除（至少保留一份） */
    deleteApiProfile: (profileId: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsDeleteApiProfile, profileId),
    /** 配置方案：一次性保存当前方案（名称 + API 配置 + 多模态配置） */
    saveCurrentApiProfile: (
      name: string,
      config: ApiConfigDto,
      multimodal: MultimodalConfigDto
    ): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSaveCurrentApiProfile, name, config, multimodal),
    saveMultimodalConfig: (dto: MultimodalConfigDto): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSaveMultimodalConfig, dto),
    saveFlag: (key: string, value: boolean): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSaveFlag, key, value),
    saveString: (key: string, value: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.settingsSaveString, key, value),
    /** 本地联网搜索的引擎目录（渲染层据此渲染选项） */
    searchEngines: (): Promise<import('../ipc/contract').SearchEngineDto[]> =>
      ipcRenderer.invoke(INVOKE.settingsSearchEngines)
  },

  /** 用量与成本：本地聚合快照 / 手动余额刷新 / CSV 导出 */
  usage: {
    overview: (): Promise<import('../ipc/contract').UsageOverviewDto> =>
      ipcRenderer.invoke(INVOKE.usageOverview),
    refreshBalance: (force?: boolean): Promise<import('../ipc/contract').UsageBalanceSnapshot> =>
      ipcRenderer.invoke(INVOKE.usageRefreshBalance, force === true),
    exportCsv: (provider?: string): Promise<import('../ipc/contract').TransferResultDto> =>
      ipcRenderer.invoke(INVOKE.usageExportCsv, provider ?? 'all')
  },

  agents: {
    list: (): Promise<AgentDto[]> => ipcRenderer.invoke(INVOKE.agentsList)
  },

  conversations: {
    list: (): Promise<ConversationSummaryDto[]> => ipcRenderer.invoke(INVOKE.conversationsLoad),
    get: (id: string): Promise<ConversationDto | null> => ipcRenderer.invoke('conversation:get', id),
    create: (agentId: string, mode: string): Promise<ConversationDto> =>
      ipcRenderer.invoke(INVOKE.conversationsCreate, agentId, mode),
    remove: (id: string): Promise<void> => ipcRenderer.invoke(INVOKE.conversationsDelete, id),
    rename: (id: string, title: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.conversationsRename, id, title)
  },

  chat: {
    send: (request: ChatSendRequest): Promise<void> => ipcRenderer.invoke(INVOKE.chatSend, request),
    abort: (conversationId: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.chatAbort, conversationId),
    /** 重新生成最后一条回答（丢弃它后面已产出的 assistant 消息后再跑一次） */
    regenerate: (request: ChatRegenerateRequest): Promise<void> =>
      ipcRenderer.invoke(INVOKE.chatRegenerate, request),
    /** 交互模式：把控件状态写回消息正文（尾标记）并持久化 */
    patchMessage: (
      conversationId: string,
      messageId: string,
      content: string
    ): Promise<void> =>
      ipcRenderer.invoke(INVOKE.messagePatch, conversationId, messageId, content)
  },

  work: {
    run: (request: WorkRunRequest): Promise<void> => ipcRenderer.invoke(INVOKE.workRun, request),
    abort: (conversationId: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workAbort, conversationId),
    /**
     * 回答一次挂起的 ask_user_question。
     * 返回 false 表示这条提问已经不在挂起列表里了（超时/已中止/已作答过），
     * 界面据此收掉卡片，不要让用户对着失效的按钮反复点。
     */
    answer: (request: WorkAnswerRequest): Promise<boolean> =>
      ipcRenderer.invoke(INVOKE.workAnswer, request)
  },

  workspace: {
    list: (conversationId: string): Promise<WorkspaceEntryDto[]> =>
      ipcRenderer.invoke(INVOKE.workspaceList, conversationId),
    listDir: (conversationId: string, path: string): Promise<WorkspaceEntryDto[]> =>
      ipcRenderer.invoke(INVOKE.workspaceListDir, conversationId, path),
    treeText: (conversationId: string): Promise<string> =>
      ipcRenderer.invoke(INVOKE.workspaceTreeText, conversationId),
    read: (conversationId: string, path: string): Promise<{ text: string; truncated: boolean }> =>
      ipcRenderer.invoke(INVOKE.workspaceRead, conversationId, path),
    readBinary: (conversationId: string, path: string): Promise<WorkspaceBinaryDto> =>
      ipcRenderer.invoke(INVOKE.workspaceReadBinary, conversationId, path),
    openFile: (conversationId: string, path: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workspaceOpenFile, conversationId, path),
    reveal: (conversationId: string, path: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workspaceReveal, conversationId, path),
    remove: (conversationId: string, path: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workspaceDelete, conversationId, path),
    clear: (conversationId: string): Promise<{ cleared: boolean }> =>
      ipcRenderer.invoke(INVOKE.workspaceClear, conversationId),
    openInFolder: (conversationId: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workspaceOpenInFolder, conversationId),
    info: (conversationId: string): Promise<WorkspaceInfoDto> =>
      ipcRenderer.invoke(INVOKE.workspaceInfo, conversationId),
    pickDirectory: (): Promise<string | null> =>
      ipcRenderer.invoke(INVOKE.workspacePickDirectory),
    setCustom: (conversationId: string, dir: string | null): Promise<WorkspaceInfoDto> =>
      ipcRenderer.invoke(INVOKE.workspaceSetCustom, conversationId, dir),
    setCommandPermission: (conversationId: string, permission: string): Promise<WorkspaceInfoDto> =>
      ipcRenderer.invoke(INVOKE.workspaceSetCommandPermission, conversationId, permission),
    exportZip: (conversationId: string): Promise<{ saved: boolean; path?: string }> =>
      ipcRenderer.invoke(INVOKE.workspaceExportZip, conversationId)
  },

  /**
   * 文件管理（8.0）：历史对话工作区浏览 / 预览 / 改名 / 删除 / 新建文件夹 / 上传 / 打包导出 / 分享。
   * 与 workspace.* 并存，旧调用与旧测试断言不动。
   */
  workspaceManager: {
    list: (): Promise<WorkspaceManagerSpaceDto[]> => ipcRenderer.invoke(INVOKE.workspaceManagerList),
    listDir: (conversationId: string, path: string): Promise<WorkspaceEntryDto[]> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerListDir, conversationId, path),
    read: (conversationId: string, path: string): Promise<WorkspaceManagerTextDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerRead, conversationId, path),
    readBinary: (conversationId: string, path: string): Promise<WorkspaceBinaryDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerReadBinary, conversationId, path),
    openFile: (conversationId: string, path: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerOpenFile, conversationId, path),
    reveal: (conversationId: string, path: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerReveal, conversationId, path),
    rename: (
      conversationId: string,
      path: string,
      newName: string
    ): Promise<WorkspaceManagerResultDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerRename, conversationId, path, newName),
    remove: (conversationId: string, path: string): Promise<WorkspaceManagerResultDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerRemove, conversationId, path),
    createFolder: (
      conversationId: string,
      parentPath: string,
      name: string
    ): Promise<WorkspaceManagerResultDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerCreateFolder, conversationId, parentPath, name),
    upload: (conversationId: string, targetDir: string): Promise<WorkspaceManagerUploadDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerUpload, conversationId, targetDir),
    exportZip: (conversationId: string, path?: string): Promise<WorkspaceManagerExportDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerExportZip, conversationId, path ?? ''),
    share: (conversationId: string, path: string): Promise<TransferResultDto> =>
      ipcRenderer.invoke(INVOKE.workspaceManagerShare, conversationId, path)
  },

  app: {
    info: (): Promise<AppInfoDto> => ipcRenderer.invoke(INVOKE.appInfo),
    /**
     * 启动诊断：把「渲染进程走到了哪一步」告诉主进程。
     * 主进程只能看到「页面加载完成」，再往里是不是真挂载成功、有没有画出帧，
     * 它一无所知 —— 白屏就发生在那段盲区里。
     */
    reportStage: (stage: RendererStage, detail?: string): Promise<void> =>
      ipcRenderer.invoke(INVOKE.appRendererStage, stage, detail)
  },

  /** 端侧增强 */
  intake: {    /** 把外部文件导入指定会话的工作区 */
    importPaths: (
      conversationId: string,
      paths: string[]
    ): Promise<{ names: string[]; imported: number; failed: string[] }> =>
      ipcRenderer.invoke(INVOKE.intakeImport, conversationId, paths),
    /** 弹系统文件选择框并导入（工作区面板的「上传」按钮） */
    pickFiles: (
      conversationId: string,
      _source?: 'file' | 'camera' | 'gallery'
    ): Promise<{ names: string[]; imported: number; failed: string[]; canceled: boolean }> =>
      ipcRenderer.invoke(INVOKE.intakePickFiles, conversationId)
  },

  /** 聊天模式的附件：选文件（返回时状态一律是 parsing，解析结果由 attachment:parsed 事件回报） */
  attachments: {
    pick: (_source?: 'file' | 'camera' | 'gallery'): Promise<import('../ipc/contract').PickedAttachmentDto[]> =>
      ipcRenderer.invoke(INVOKE.attachmentsPick)
  },

  /** 工作模式执行中插话；返回是否被接受（false 时应改走普通发送） */
  steer: (conversationId: string, text: string): Promise<boolean> =>
    ipcRenderer.invoke(INVOKE.workSteer, conversationId, text),

  /** 会话的任务统计与当前目标（工作区面板的统计卡与目标卡） */
  stats: (conversationId: string): Promise<import('../ipc/contract').ConversationStatsDto> =>
    ipcRenderer.invoke(INVOKE.conversationStats, conversationId),

  /** 本会话的产物汇总（对话流末尾的 Changes 卡） */
  artifacts: (conversationId: string): Promise<import('../ipc/contract').WorkArtifactsDto> =>
    ipcRenderer.invoke(INVOKE.conversationArtifacts, conversationId),

  /** 表格提取：选图 → 识别 → 返回清洗过的 <table> 片段 */
  tableOcr: {
    pickImage: (): Promise<import('../ipc/contract').TableOcrImageDto | null> =>
      ipcRenderer.invoke(INVOKE.tableOcrPickImage),
    run: (
      imagePath: string,
      model: string
    ): Promise<import('../ipc/contract').TableOcrResultDto> =>
      ipcRenderer.invoke(INVOKE.tableOcrRun, imagePath, model)
  },

  messages: {
    /** 把一条回答导出为 Word */
    exportDocx: (
      conversationId: string,
      messageId: string,
      suggestedName?: string
    ): Promise<{ saved: boolean; path?: string }> =>
      ipcRenderer.invoke(INVOKE.messageExportDocx, conversationId, messageId, suggestedName)
  },

  /**
   * 统一的导出 / 分享入口（工作区压缩包 / 单个文件 / 一条回答的 Word）。
   * save 先弹系统保存位置选择；share 调起系统分享面板或直接微信。
   */
  transfer: (request: import('../ipc/contract').TransferRequestDto) =>
    ipcRenderer.invoke(INVOKE.fileTransfer, request) as Promise<
      import('../ipc/contract').TransferResultDto
    >,

  /**
   * 拖拽进来的 File 对象在开启 contextIsolation 后拿不到真实路径，
   * 必须经 webUtils.getPathForFile 换算。这里只暴露这一个转换函数，
   * 不把整个 webUtils 交给渲染进程。
   */
  files: {
    pathForFile: (file: File): string => webUtils.getPathForFile(file)
  },

  /** 语音输入（录音 → 转写） */
  asr: {
    transcribe(audio: Uint8Array, mime: string): Promise<{ ok: boolean; text: string; error: string }> {
      return ipcRenderer.invoke(INVOKE.asrTranscribe, audio, mime)
    }
  },

  /** 订阅主进程事件；返回取消订阅函数 */
  onEvent: (listener: (event: GuncatEvent) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, payload: GuncatEvent): void => listener(payload)
    ipcRenderer.on(EVENT, handler)
    return () => {
      ipcRenderer.removeListener(EVENT, handler)
    }
  }
}

export type GuncatApi = typeof api

contextBridge.exposeInMainWorld('guncat', api)
