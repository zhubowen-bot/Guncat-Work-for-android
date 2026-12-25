# 更新记录

> [← 返回 README](README.md)

本文件只记录 **Android 版**。电脑版见
[Guncat-Work-for-pc](https://github.com/zhubowen-bot/Guncat-Work-for-pc)，鸿蒙版见
[Guncat-Work-for-hmos](https://github.com/zhubowen-bot/Guncat-Work-for-hmos)。

> `7.0.0` 是首个正式版；此前的 `0.2.x` 均为测试版，能力已并入 7.0.0，原文归档在文末。

---

## 8.0.0（2026-12-25）

> 与鸿蒙版 8.0.0 功能对齐，同一版本号。本版只记录 Android 版实际落地的功能；鸿蒙专属的卡片白底描边、侧栏玻璃选中、系统矢量图标等纯视觉改版，targetSdk 26、原生 CPython 异步/调度等性能与平台项有意不同步，Android 保留自己的视觉语言与运行方式（取舍规则见 [AGENTS.md](AGENTS.md)「跨端同步」）。

### 设置

- **新增「更新日志」**：设置 →「系统」→「更新日志」集中展示随应用打包的全部历史版本发布说明，整批复用鸿蒙版三端 release（`v8.0.0-preview` → `v7.3.0` → `v7.2.0` → `v7.1.0` → `v7.0.0-alpha` → `v7.0.0` → `v6.3.0` → `v6.2.0`，与上游同文件、同顺序），按产品发布顺序从新到旧排列，不按当前应用版本或已发端过滤，也不按文件名、版本号或日期自动排序；点任一版本可阅读完整 Markdown 发布说明并返回列表。
- **新增「AI生成标识」开关，默认关闭**：设置 →「系统」→「AI生成标识」子页内的开关控制界面与复制/导出产物中的显式、隐式标识；设置首页入口行只显示「已开启」或「已关闭」。新版本升级后默认关闭，只有用户手动打开后才写入。关闭时回答、工作/交互模式、朗读控制条与产物卡片不显示 AI生成 角标；复制文本不追加标记；分享、导出与工作区 ZIP 不生成带标识副本或说明文件；生成的 Word / PowerPoint / Excel / SVG / PNG 预览以及 Office Studio 产物不写入任何可见标识或隐式元数据。开关只影响之后新生成、复制或导出的内容，不修改已有文件。主进程与渲染层分别同步状态，Python 侧通过 `GUNCAT_AIGC_MARK` 环境变量读取同一开关。
- **新增「合规与许可」页**：设置 →「系统」→「合规与许可」集中说明 AI 生成内容标识（显式/隐式字段、各出口行为与不涉及场景）及随包第三方组件与许可证原文（可逐份展开阅读）；内容按 Android 实际随包组件（内置 Termux/CPython、PDF.js、Office Studio 动画库、React 等）整理。
- **模型配置页新增「配置指引」**：设置 →「模型」→「模型配置」右上角「配置指引」打开 DeepSeek 配置页，按「选择 DeepSeek 方案 → 注册或登录开放平台 → 进入 API keys → 创建并复制 Key → 粘贴回应用」五步说明并附关键步骤截图；提供「打开 DeepSeek 开放平台」「复制平台链接」入口，说明密钥只显示一次、只保存在本机、更换密钥时直接覆盖旧值。桌面与 Android 窄屏均可进入，子页支持逐级返回。

### 个性化指令

- **每条指令可单独开启或关闭**：设置 →「能力」→「个性化指令」列表里每条右侧都有独立开关，随时停用或重新启用；关闭后保留名称、正文与生效范围并标注「已关闭」，只是不再拼进系统提示词，重新打开后下一次请求即恢复；仍有启用条目时入口副标题显示已开启数量。编辑并保存一条已关闭的指令不会把它重新启用。旧存档缺少该字段时按启用处理。

### 工作模式

- **最终输出不再固定附带 mermaid 导图与「自检报告」**：移除每次回答末尾必须画 mermaid 任务导图、并把交付前自检结果逐项 PASS/FAIL 作为「自检报告」输出的硬性要求；自检清单改为仅在内部执行，最终总结只按任务本身交付内容。系统提示词同步清理 mermaid 章节与相关勾选项。
- **新增 `select_artifacts(paths)` 工具**：模型在输出最终总结前根据工作区实际文件选定产物卡片展示的最终交付物并决定顺序；只展示用户最终要的成品（可过滤草稿、中间 JSON、临时脚本、下载素材、子代理过程文件与被替代版本）；列出的路径必须是工作区里真实存在的文件，缺失或不是文件时会报错并列出问题路径；传空数组表示没有产物、卡片不出现；清单同时写入工具记录 `meta` 与工作区 `.artifacts.json`，旧会话没有选择记录时仍按原先写文件工具汇总规则展示。
- **技能与交付提示词升级为 Office Studio 路线**：旧版 `write_docx / read_docx / edit_docx / write_xlsx / read_xlsx / edit_xlsx / write_pptx / read_ppt / edit_ppt` 与 `transform_file / run_js` 保留为简单草稿/旧会话兼容；新任务改为先 `load_skill` 读技能，再按需 `extract_skill_assets` 释放随包脚本，用 `run_command` 里的内置 `python3`（pandas / numpy / openpyxl / python-docx / python-pptx 与随包 `guncat_office`）做数据处理与正式 Office 构建，产物用 `select_artifacts` 登记。`load_skill` 结果改用独立的技能预算（最高约 3 万字符），不再在 1.2 万字符处截断；其余工具结果仍按通用上限截断并落 `.spill/`。

### 图片输入

- **图片优先走 Files API，支持网络 URL 直传**：DeepSeek 官方域名（`deepseek.com` / `*.deepseek.com`）下，本地图片与 `view_image` 读取的图片优先上传 Files API，通过 `file_id` 引用并在后续工具轮复用，不再反复发送大段 Base64；上传失败自动回退 Base64 内联，非官方端点仍走 Base64。`view_image` 新增 `url` 参数：公网 http(s) 图片（不超过 8192 字符）可直接交给模型服务端读取，无需先下载到工作区；本地 `path` 图片优先返回原始字节，超过 8MB 才使用既有 JPEG 兜底压缩。三协议构建器分别支持 `file_id` / `url` / `base64`（Completions、Responses、Anthropic），Anthropic Messages 引用 `file_id` 时携带 `anthropic-beta: files-api-2025-04-14`，DeepSeek 兼容端点从首轮起固定携带。旧会话里尚未上传的历史图片会在首次请求时一次性迁移到 Files API，成功或失败结果都随会话保存（`fileUploadTried`），后续轮次与重启后不再改写历史前缀；聊天模式与工作模式共用同一口径。

### 技能体系（Skills v2）与 Office Studio

- **技能库重构为可执行 Agent Skills**：移除旧的「主 Skill → 分支 Skill」两层路由、手写注册表与「未加载即违规」式强制加载；技能平铺为 `resources/skills/<id>/`（`SKILL.md` + 参考资料 + Python 脚本 + 模板资产），共 **47 支 / 433 个文件**，元数据单一事实源，目录由 `SkillCatalog` 按领域分组、按需加载。系统提示词只注入紧凑技能目录，`list_skills` 按领域列出触发语义与资源数量，`load_skill` 默认只读 `SKILL.md`（建议 4k–16k 字符），需要深入时按资源索引显式加载对应 reference。
- **新增 `extract_skill_assets(name)` 工具**：把技能随包的脚本、模板、样例释放到工作区 `.skills/<id>/`（幂等覆盖、只认目录中登记的技能与文件），之后可用 `run_command` 的 `python3` 直接运行（如 `python3 .skills/<id>/scripts/xxx.py --help`）；纯指导型技能提示无需释放；二进制/脚本资源不能直接 `load_skill`，会提示改用释放工具。`load_skill` 单文件上限 32,000 字符、结果上限 36,000 字符（主循环与子代理一致）。
- **Android 工具名映射**：Android 没有 `run_python`/`shell` 工具，真实执行通道是 `run_command`（内置 bash + python3）。技能正文保持与上游一致，加载 `SKILL.md` 时统一附加「Android 工具映射」说明（`run_python` / `shell` → `run_command` + 内置 `python3`），`extract_skill_assets` 的运行提示也使用 `run_command`；reference 与脚本正文不重复加注。
- **新增随包 Office Studio Python 引擎 `guncat_office`**：`resources/python/guncat_office/`（12 个 .py，单一来源，随桌面与 Android 资源目录发布）提供 PPT/Word/Excel 设计引擎：Deck/Slide（自由构图、矢量图表、图标、原生动画、Morph、自动播放、程序化动态 GIF、预览与 QA）、Doc（主题封面、目录域、分节页眉页脚、统计卡、三线表、图表、预览）、Workbook（KPI 看板、原生图表、条件格式、数据验证、财务模型、公式缓存、预览）。Android 侧由 `scripts/add-python-preset.py` 注入内置 Termux bootstrap 的 site-packages，真机 `python3` 可直接 `import guncat_office`；桌面 `run_command` 通过 `PYTHONPATH=<resources>/python` 导入。AIGC 制作/传播者编码统一为 `com.guncat.work`。
- **随包资源进入 Android 运行时**：`src/mobile/resources.ts` 把技能文本（md/py/json/html/csv/jsonl/mplstyle 等）与二进制资产（png/docx，经 Vite 虚拟模块 base64 解码为 `Uint8Array`）写入 memfs `/guncat/resources/skills/**`；桌面端继续直接读 `resources/`。技能脚本依赖的纯 Python 包（openpyxl/python-docx/python-pptx/XlsxWriter 等）已随 bootstrap 预置，Pillow/lxml/numpy 来自内置 Termux 原生包；`python scripts/add-python-preset.py --verify` 会逐字节核对 `resources/python` 与 bootstrap 内副本。

### 交互模式

- **每份交互界面回答底部固定一句话总结**：新增 `Summary(text)` 组件，作为 root Card 的最后一个元素；渲染层把卡片流末尾的唯一「一句话总结」卡片固定在回答最底部（原位置的 Summary 不再重复出现）。模型未单独给出时从正文首段（TextContent / Callout / TextCallout）→ 标题 → 其他文本自动摘一句兜底，输出被截断时也照常显示；纯文本/无界面回答不追加总结卡。`GuncatUiPrompt`、八档能力调度提示词与导出文档同步要求以 `Summary` 收尾。
- **图表与卡片排版功能修补（保留 Android 原有视觉语言）**：柱状图柱宽封顶居中、组间与多系列留缝、加基线、类别标签独立一行并与柱组对齐；横向条形图支持多系列与长名称换行；`PieChart` 新增可选 `unit` 参数（不传只显示百分比，环形中心合计一并带单位），环形图随宽度自适应——宽时左图右图例、名称长时百分比与具体值分行、过窄时图例移到下方；雷达图维度名称贴合各自轴顶点；指标卡单位/口径紧跟数值同行；卡片块支持 `layout="list"` 单列整行与默认两列网格、奇数项末项自动整行、两列窄格中 IconText/ImageText 自动竖排；图表、图例、指标说明、表格与卡片标题的长文本改为完整换行显示，不再用省略号截断。
- **提示词同步**：`GuncatUiLibrary` / `GuncatUiPrompt` 增加 Summary、PieChart unit 与各卡片块 layout 说明、手机竖屏优先排版规则（标题长度、单位位置、柱状图类别数量、长名称改用横向条形图）；`RICHNESS_TIER_QUANTITY` 与能力调度八档提示词要求长文不计入组件数量、每 1–2 个主要小节至少配 1 个卡片块/图表/指标卡/可交互控件、整份界面尽量 8–12+ 个卡片类组件，并在确有真实动作时优先表单/滑块/开关/单选/下拉等可交互控件；轻简档行为不变。`resources/interactive-tier-*.md` 与 `docs/prompts/` 同步重新生成。
- **不同步**：鸿蒙的卡片白底描边阴影、选项卡统一外框、系统矢量图标去圆底、字号/圆角等纯视觉改版未移植，Android 交互组件继续沿用现有主题与卡片风格。

### 文件管理

- **新增「文件管理」入口，统一管理各历史对话的工作区文件**：窄屏抽屉在「新建对话」下方、「表格提取」上方，宽屏侧栏在「新建会话」下方，另有折叠态图标入口；打开全屏 `FileManagerPage`。页面按历史对话列出已有内容的工作区（工作区根目录为空时不显示；只过滤主列表这一层，内部空子目录照常显示），顶部可按 全部 / 工作模式 / 交互模式 / 聊天 筛选，支持按最近修改、最早修改、最近创建、最早创建、名称排序，进入目录后可逐层浏览（面包屑/返回上一级）。
- **预览与操作**：文本类文件（txt/md/json/csv 等）页内预览最多前 128 KB（超出标注截断）；常用图片页内预览；其余格式走系统「打开方式」或默认程序；支持单文件、文件夹、整个工作区打包导出 ZIP，文件分享，重命名，删除（二次确认），上传到当前目录，新建文件夹。所有改动直接作用于对应会话的 `filesDir/workspaces/<会话ID>/` 目录，与历史对话共享同一份文件；改名/删除后旧路径的编辑登记（FileObservation）、文件树缓存与 Office 全文缓存立即失效，并通知聊天页刷新当前工作区列表；历史对话下一次读取即可看到最新文件。
- **宿主接口**：新增 `WorkspaceManagerService` 与 `window.guncat.workspaceManager` 契约，Electron 主进程（`main/ipc.ts` + preload）与 Android WebView 宿主（`mobile/host/index.ts`）同时实现列表/目录/预览/上传/新建文件夹/重命名/删除/导出分享；统一导出/分享通道支持目录打包、整工作区打包与单文件分享，并在 AIGC 开关打开时对 Markdown/纯文本/HTML/SVG 使用带标识的临时副本（不改原文件）。

### 会话管理

- **同一模式只保留一条空的新对话**：在历史对话里点「新建对话」不再堆出多条空白的同模式新对话；启动时也会回收旧版本遗漏的多余空草稿。清理只针对工作区里没有文件的空对话；分享或拍照已经落盘的空草稿会继续保留且不被复用为空白新对话；带文件的空草稿与运行中的会话都受保护，不会误删。

### Harness 内核

- **只读 shell 命令可并发执行**：模型在同一轮里连续要求 `ls`、`cat`、`grep`、`find`、`git status/log/diff` 等只读命令时，它们与只读文件工具一起进并发组（有界滚动池，最多 4 个），多条检查命令不再一条条排队；只读判定是静态白名单（`ShellCommandPolicy`）：带重定向、管道写入、命令替换、变量展开、`;`/`&&`/`||`/后台、子 shell、`find -delete/-exec`、`sed -i`、`sort -o` 等写入或不确定语法一律按写入串行。并行组结果、工具事件、图片附件与工具记录回填保持模型顺序；`subagent` 并行安全能力保留。
- **摘要请求超限时继续压缩而不是直接丢弃**：上下文压缩请求本身遇到上下文超限时，逐条移除最旧的非 system 历史后重试（最多 8 条），尽量仍由模型生成状态摘要；仍失败才回退为整条裁剪。
- **项目约定自动生效**：工作区根目录的 `AGENTS.md` / `CLAUDE.md` / `GUNCAT.md` 由系统按顺序读取第一个有效文件，作为最新的「【项目指令】」user 消息交给模型，不再依赖模型先调用 `read_file`；正文最多载入 24,000 字符，超长时明确标注截断并保留 `read_file` 续读入口；修改文件后下一轮自动刷新。每轮读取开销有硬边界（只检查根目录三个文件名、每次最多 96KB）；项目约定只作为约定，不获得系统权限，不能覆盖用户当前要求。
- **长任务压缩保留用户原话**：自动压缩早期历史时，除模型生成的状态摘要外，还按时间顺序保留原始用户要求（合计最多 16,000 字符、单条最多 6,000 字符，优先保留最新；超长保留头尾），避免长程任务执行久了忘记早期目标、格式或禁止项。上下文仍超限时优先裁剪较早的过程消息，不再先删掉刚生成的摘要与保留原话。
- **工具结果上限与溢出暂存**：`load_skill` 结果使用技能专用上限 36,000 字符；其它工具结果超过通用上限（12,000 字符）先头尾保留式截断并写入工作区 `.spill/`，模型可按定位提示用 `read_file` 读取原文。子代理结果上限与主循环一致，并排除 `select_artifacts` / `extract_skill_assets` / `run_command` / `job_*` 等会越过产出目录隔离的工具。
- **模型配置与设置读回**：`loadSettings` 的 `flags` 带出 AI 生成标识开关；主进程在启动、读取设置与保存开关时同步 `AigcMark` 状态。

### AI 生成内容标识（开关打开时生效）

- **应用内显式标识**：对话回答、工作模式每回合最终回答（含折叠栏内历史轮正文）、交互模式最终回答、朗读控制条与产物卡片显示 `AI生成` 角标；仅开关打开时渲染，关闭不占位。
- **复制与导出带标识**：复制纯文本/Markdown 时在末尾追加 `AI生成` / `> AI生成`（已有标记不重复）；代码块复制、选中片段系统复制与表格 HTML 复制不追加；导出的 Word 在正文末尾和每页页脚显示 8pt 浅灰 `AI生成`；生成的 PowerPoint 每页左下角、Excel 打印页脚、SVG 右下角也带标识。
- **文件元数据隐式标识**：生成的 Word / PowerPoint / Excel 在 `docProps/custom.xml` 写入 `AIGC` 自定义属性，SVG 写入 `<metadata id="aigc-mark">`，SVG 预览 PNG 写入 `AIGC` tEXt 块；字段按 GB 45438-2025 附录 E 记录生成合成标签、服务提供者名称/编码（`Guncat Work (com.guncat.work)`）、内容制作编号和传播者信息；每个文件只保留一份。Python `guncat_office` 产物读取同一开关并自动写入显式/隐式标识。
- **导出边界**：分享/导出 Markdown、纯文本、HTML、SVG 时使用带标识的临时副本，工作区原文件不变；工作区 ZIP 根目录附 `_AI生成内容标识.txt`，包内 Markdown/纯文本/HTML/SVG 副本带标识、原文件不变；CSV/JSON 等结构化数据为保持可机读性不插入会破坏数据结构的标识行，其属性在应用内角标和说明文件中体现。关闭开关时所有出口恢复原样，旧产物不追溯修改。
- **不涉及的场景**：应用不生成或导出音频、视频文件，不提供合成人声/仿声、人脸生成/替换/操控、姿态操控等深度合成能力；朗读使用系统 TTS 播放 AI 文本，不提供音色克隆。

### 修复

- **混杂 LaTeX 的正文在公式行处被截断**：非围栏正文只有在至少包含一行组件语句（`name = 库内组件(`）时才当界面程序；绑定声明与行内公式的区分排除 LaTeX 命令（反斜杠）、闭合 `$`，并要求绑定值以字面量开头。带 LaTeX 行内公式的回答不再停在公式处、不再出现「界面程序为空」的空块；`textOnly`、会话标题用的 `plainSummary` 与导出的 Word 都拿到完整正文。
- **裸代码围栏被当成界面意图，交互模式白跑一次补救**：`GuncatUiParts.needsRepair` 改用 `hasExplicitUiFence`（只认 `guncat-ui` / `openui-lang`），不带语言标记的代码块继续按普通 Markdown 代码块渲染与复制，不再触发补救请求与「界面已重新生成」。

- **升级安装后 `guncat_office` 缺失（`ModuleNotFoundError`）**：`bootstrap-aarch64.zip` 已加入 `guncat_office`，但旧版 `TermuxBootstrap.VERSION` 未变，已安装旧版的设备因 `.guncat-bootstrap` 标记相同而跳过解压，真机 `python3 deck/build_deck.py` 报 `No module named 'guncat_office'`。现已把 `TermuxBootstrap.VERSION` 提升到 `2026.12.25-r2+tools3+guncat_office4`，升级安装会重建 `abcd` 并解出 `guncat_office`；同一规则写入 `AGENTS.md`、`docs/ANDROID.md`、`README.md` 与 `scripts/add-python-preset.py` 头部（bootstrap 内容有变必须提升 VERSION，`--verify` 通过不能替代版本提升）。
- **Android 仅常规 CJK 字体时 `guncat_office` 预览字体解析全部落空**：真机 `/system/fonts` 没有粗体 CJK、Arial、Impact、Consolas 时，`core.resolve_font(family, bold=True)` 对所有字族返回 `None`，`pil_font` 退化为不可缩放的默认字体，Pillow 预览的粗体标题/大数字/图表刻度消失且测宽严重偏小（`line_width_pt("把复杂", "HarmonyOS Sans SC", 78pt, bold=True)` 3.75pt，应约 234pt），而 QA 仍报 0 error/0 warning。已修 `resources/python/guncat_office/core.py`：候选按「目标字族 → 同字族常规体 → 通用 CJK 无衬线（HarmonyOS Sans / Noto CJK）→ `guncat_fonts.path()`」逐级回退，精确匹配兼容空格/下划线文件名，`pil_font` 的空分支走 `guncat_fonts.path()` 且缓存键纳入 family/bold；`ppt.py` 的 QA 在无可用字体时新增 `font_unresolved` 警告；`scripts/python-preset/guncat_fonts.py` 的系统字体候选提前 `HarmonyOS_Sans_SC.ttf`。本修复是 Android 本地补丁（上游鸿蒙仓 4.0.0 尚未包含），同步上游 `guncat_office` 时必须保留/回补；`.pptx/.docx/.xlsx` 本体不受影响，无粗体 CJK 时预览以常规字重绘制（可见、字号与测宽/换行正确）。

### 验证

- `npm run typecheck`：node / web / mobile 三套 tsconfig 全部通过。
- `node scripts/ipc-check.mjs`：578 项通过、0 失败（项目指令快照断言按 8.0 的独立【项目指令】消息更新；工作区项目指令、编辑前读取、CommandGuard 等回归保持通过）。
- `node scripts/render-check.mjs`：360 项通过、0 失败（交互组件、设置页 SSR、手机首帧等）。
- `node scripts/guard-corpus.mjs` 46 项、`scripts/mirror-check.mjs` 33 项、`scripts/startup-check.mjs` 150 项、`scripts/check-emoji.mjs src/renderer` 全部通过。
- `node scripts/run-smoke.mjs`：383 项通过、2 项失败，且这两项在同步前的 HEAD 基线日志（`.tmp/baseline-smoke.log`）里即已存在（Windows 路径副标题的 `\n` 转义断言、completions 无 tools 时的 reasoning_content 旧断言），本版未引入新的失败；新增/更新的断言覆盖 `view_image` 原始字节与 URL 直传、Skills v2 的 `load_skill` / `extract_skill_assets` 与 `select_artifacts`（成功/缺失/清空）。
- 专项自测（脚本放 `.tmp/`，不入库）：WFS 工作区管理/产物选择/view_image/项目指令/技能/AIGC ZIP 与 SVG/PNG 共 172 项；AIGC 关闭/开启下 docx/xlsx/pptx 元数据与页脚真实解包校验、Python 环境变量、渲染层状态；SessionManager 只读并发/压缩保留/项目指令/空草稿/图片字段 69 项；交互 Summary 与多主题无头 Chrome 布局 163 项；文件管理桌面 IPC、移动宿主联动、分享与 390×844 / 360×640 / 1280×800 布局审计；Skills 资源在 Vite dev 与 build 两种模式下 433 个文件逐字节回读；`guncat_office` compileall/导入/AIGC 开关；`python scripts/add-python-preset.py --verify` 通过。
- `node scripts/android-check.mjs`：在最终构建产物上全部通过（首屏、抽屉、设置页、内置 Shell、run_js、PDF、工作模式 `run_command`、持久化、无页面级异常）。
- `npm run dist:android`：产出 `release/Guncat-Work-8.0.0-android.apk`（versionName 8.0.0，253.3 MB）；APK 内核对包含 433 个技能文件、`resources/python/guncat_office`、`resources/releases/` 的 8 篇鸿蒙版三端发布说明（含 `v8.0.0-preview.md`，无自拟 `v8.0.0.md`）与更新后的内置 bootstrap。
- 升级/字体回归：APK 的 `classes.dex` 只含新 bootstrap 版本串，嵌套 `bootstrap-aarch64.zip` 含修复后的 `guncat_office/core.py`（`_fallback_font_file`）、`ppt.py`（`font_unresolved`）与新版 `guncat_fonts.py`；模拟 Android 仅一份常规 CJK 字体时，`HarmonyOS Sans SC / Arial / Georgia / Impact / Consolas / STSong / Microsoft YaHei` × regular/bold 全部解析到该可用常规体，`line_width_pt("把复杂", "HarmonyOS Sans SC", 78pt, bold=True)=234.00pt`（修前 3.75pt）、156px `getlength("把复杂")=468.0px`（修前 15px）；最小 2 页 Deck 端到端生成 `out.pptx` 与 `slide-01/02.png`、`contact-sheet.png`，`qa.ok=True` 且无 `font_unresolved` 告警；完全无可用字体时 QA 正确报 `font_unresolved` 警告；`scripts/add-python-preset.py --verify` 通过。

### 系统兼容性、未同步项与版本号

- Android 保持 `targetSdk 28`（执行应用私有目录内 Termux 文件的系统硬前提）、`minSdk 28`；内置终端仍只提供 arm64，首次启动解压约 700MB。
- 鸿蒙版 8.0.0 的以下改动有意**不同步**：侧栏新建/表格提取改列表行与玻璃选中态等视觉重做、交互模式卡片白底描边阴影与选项卡外框、系统 SymbolGlyph 图标去圆底、输入区/字号纯视觉改版；`targetSdkVersion` 升到 26；原生 CPython 异步/降优先级/堆回收等性能优化（Android 的 Python 本就运行在内置 Termux 子进程中，不阻塞界面线程）；以及上游的 CI、GitHub Actions、Agents.md、CodeQL/AI review、贡献者名单等仓库治理内容。
- 版本号：`package.json` 与 `package-lock.json`、`Constants.APP_VERSION`、`AndroidManifest.xml` 的 `versionName`、README 徽章与安装包名同步升至 `8.0.0`（Android `versionCode` 仍由构建脚本按分钟生成、只增不减）。应用内更新日志复用鸿蒙版三端 release（含 `v8.0.0-preview` 等 8 篇）；本 `CHANGELOG.md` 保留 Android 8.0.0 条目，不用于生成 `resources/releases/`。

## 7.3.0（2026-11-09）

### 能力：新增「个性化指令」并按生效范围拼进系统提示词

- **入口与编辑**：设置 →「能力」→「个性化指令」。列表可新建、点选编辑；编辑页支持
  可选名称（40 字）、指令正文（8000 字上限）、**Markdown 渲染开关**（默认关闭，编辑
  原文；打开后预览，落盘始终是原文，纯文本用户不受影响）、生效范围多选——交互模式 /
  工作模式 / 每个聊天引擎（至少选一项，新建默认勾选前两者）。编辑态可删除（页内二次
  确认）；有未保存修改时返回会先确认。入口副标题动态显示「尚未添加 / 共 N 条」。
- **自动拼接**：保存后从下一次请求开始，在所选范围的系统提示词**末尾**追加
  「# 个性化指令（用户在设置中添加）」段落；每条正文包在
  `<personal-instruction name="…">…</personal-instruction>` 标签里，并说明这是长期
  用户偏好、不是新任务、与安全/事实纪律冲突时以后者为准。
- **三入口覆盖**：交互模式、工作模式（含上下文压缩后重建的提示词）、各聊天引擎
  （克隆一份请求智能体，不改会话状态与共享智能体对象）。原有提示词前缀逐字节不变、
  只在结尾追加——指令不改时相邻轮次仍能命中模型侧 KV 缓存，改指令只影响最后一段。
- **边界**：只存本机 Preferences（`guncat_personal_instructions`）；单条正文 8000 字、
  拼接总预算 16000 字符（超出按顺序截断并标注）；不注入子代理、会话标题生成、上下文
  摘要、多模态解析、交互模式界面补救等内部请求，不改变工具面与权限。
- **验证**：`npm run smoke` 新增第 24 组断言（解析容错 / 包裹与属性转义 / 生效范围
  过滤 / 长度预算截断 / Store 往返 / 三协议请求体注入 / 无条目时前缀逐字节不变），
  设置页 SSR 与手机首帧断言同步覆盖新入口与编辑页。

### 交互模式：新增「能力调度」九档提示词

- **能力调度**：设置 →「能力」→「能力调度」新增九档——轻简 / 效率 / 专家 / 经典 /
  论文转换 / 法律检索 / 深度研究 / 信息筛滤 / LLM评估，默认「轻简」。轻简档原封不动
  复用原交互模式提示词，行为与速度不变；其余八档把聊天引擎对应智能体的成熟提示词
  主体移植进交互模式，主体逐字保留，只做交付形态适配：文字用界面组件承载、mermaid
  由界面分层替代、确认参数改界面表单、平台工具映射为交互模式真实工具。档位只影响
  交互模式，工作模式与聊天模式不受影响；切档在下一个任务开始生效，缺档位主体时
  自动回退轻简。
- **档位丰富度口径**：八档把「输出丰富度原则」落成交互模式计量——组件、卡片、图表、
  分层与每块内容长度越多越好，12~20+ 个组件是常态、不设上限；轻简档保持原
  「典型 8~14 个组件、够用为准」。同时修正「列表与追问」分组名与分组表不一致的问题：
  `ListBlock` / `ListItem` 此前从未出现在任何档位的组件清单里。
- **工具面按档位只增不删**：交互模式基础工具面仍是 27 个；检索 / 多阶段档位在其上
  追加 `record_search`、`todo_write`（效率 / 经典 / 信息筛滤 28 个，专家 / 法律检索 /
  深度研究 / LLM评估 29 个，轻简与论文转换保持 27 个）。长程维护类工具
  （`goal_*` / `schedule_*` / `session_search` / `subagent` 等）在任何档位都不下发。
- **提示词可核对**：新增[《交互模式能力调度提示词适配说明》](docs/prompts/interactive-tier-adaptation.md)
  与[九档完整组合提示词导出](docs/prompts/interactive-tiers/README.md)，可用
  `node scripts/dump-interactive-tiers.mjs` 从真实模块 + 档位主体重新生成；轻简档与旧
  四段组装的逐字节一致性由 `scripts/smoke.ts` 与导出脚本双重断言钉住。

## 7.2.0（2026-11-05）

### 用量与成本：指标切换影响主要展示并重整页面头部

- **指标联动**：今日 / 近 7 天 / 本月 / 本月预计四张汇总卡不再固定显示费用；切换
  「费用 / Tokens / 请求数」后，主数值换成对应指标，另外两项退到副行；热力图标题同步
  标注当前着色指标，筛选会同时作用于汇总卡、热力图、日详情与模型占比。
- **头部与工具栏**：返回键与标题收进居中的头部内层，刷新 / 导出 CSV 从头部移到筛选
  工具栏；服务商与主指标合并成全局筛选，不再散落在热力图卡片里。设置页把「用量与成本」
  从「系统」拆成独立的「用量」分组。
- **手机端**：筛选区改为纵向堆叠，刷新 / 导出单独成行并以分隔线隔开；头部不再换行，
  汇总卡与热力图在窄屏保持完整宽度。

### 用量与成本：新增 AI 用量与成本统计与每日热力图

- **本地账本**：新增 `UsageService`，每个 LLM 响应结束时归一化一次 usage，并按
  「日期 → 服务商 → 模型 → 高峰/空闲」O(1) 合入日桶；4 秒防抖原子落盘到应用私有目录
  `usage/usage-ledger.json`，保留 400 天、超期裁剪。不保存请求级明细与消息内容，统计
  全程 `try/catch`，失败不会影响聊天与 Agent 主流程。
- **三协议与 OpenCode 归一化**：Completions / Responses / Anthropic 的缓存命中、未命中、
  缓存写入与输出 token 分别按各自字段口径归一；OpenCode Go 优先读取
  `usage.opencode.tokens`，并单独记录 `list_cost` / `allowance` / `billing_source`。
  服务商按 Base URL 识别，不按模型名把 OpenCode 请求误套成 DeepSeek 峰谷价。
- **计价与峰谷**：DeepSeek 按官方人民币价目本地计价（Flash / Pro × 高峰 / 空闲），
  服务端搜索与抓取按 5 元 / 1000 次计入；页面按固定汇率 7.2 折算展示，OpenCode 使用
  网关返回的 `list_cost` 作为等价按量成本。峰谷按北京时间判定：工作日 09:00–12:00、
  14:00–18:00 为高峰，周末与法定节假日全天空闲；内置 2024–2026 年节假日表，2027 年
  及以后尚未公布时按工作日高峰保守估算。
- **页面**：侧栏与设置页新增「用量与成本」入口，工作区详情卡显示本轮 tokens 与费用。
  页面包含今日 / 近 7 天 / 本月 / 本月预计汇总卡、最近 53 周每日热力图（费用 / Tokens /
  请求数三种着色）、点选某天的峰谷与 token 构成及模型占比、DeepSeek 余额对账（10 分钟
  节流、可手动刷新）、OpenCode 额度窗口与计费来源、本月预算（80% 接近 / 100% 超出提示），
  以及按日 CSV 导出（UTF-8 BOM、含人民币折算列）。页脚标注价目表版本、汇率、峰谷口径、
  节假日覆盖、本地累计、缺失 usage / 估算计价请求数、统计范围与账本路径。
- **边界**：页面只在打开时读取主进程 / 移动宿主聚合好的快照；不扫描会话历史、不轮询、
  不带后台任务。DeepSeek 余额只作对账，不计入热力图与每日统计。
- **接入**：`ChatService` 与 `AgentLoopService` 为 DeepSeek 流式请求补上
  `stream_options.include_usage`；多模态解析与表格 OCR 等非流式请求走
  `recordDirect`。统计覆盖主对话、Agent Loop、子代理、会话标题、上下文压缩、UI 补救、
  多模态解析与表格识别。桌面 preload / IPC 与 Android 移动宿主提供同一组
  `usage:overview` / `usage:refreshBalance` / `usage:exportCsv` 接口。
- **回归**：`smoke` 新增 22 / 22b 两组用量断言，覆盖三协议字段口径、OpenCode 字段优先级、
  峰谷边界（含周末与法定节假日）、DeepSeek 峰谷计价、日聚合、缺失 usage 标记、400 天
  裁剪、CSV BOM / 表头 / 峰谷行与 53 周热力图；并验证 DeepSeek 流式请求与 Agent Loop
  都补了 `include_usage`，以及 `UsageService` 落盘后 `overview` 能读到日桶。

### 交互模式：卡片文本不再被截断

- **根因**：交互模式的界面程序由模型手写，字符串偶尔会出现漏转义的引号（`"本月"增长"明显"`）、
  单引号包裹的英文撇号（`'It's a test'`）、以反斜杠结尾的 Windows 路径；旧词法器一见引号就收口，
  于是副标题只保留前半句，后半句被当成新的 token 丢掉，严重时还会把后面的组件一起吞掉。
  中文输出里的全角逗号/括号（`CardHeader("标题"，"副标题")`）也会被当成未知字符跳过，
  导致后续参数整段消失；另外单个文本字段有 4000 字上限、控件状态写回的 400ms 防抖会把旧一帧正文
  覆盖回消息，短字段里的 Markdown 链接引用定义（`[来源]: https://…`）还会被整行吃掉。
- **修复**：字符串扫描改为「只有引号后紧跟合法边界才收口」，内部引号、撇号、路径反斜杠按正文保留；
  整行仍无法干净解析时，按行重切并对可疑字符串做有上限的收尾位置重试；顶层 `+` 拼接跨行按续行处理；
  字符串外的全角标点归一成 ASCII，缺逗号时不再丢弃下一个参数；单字段文本上限与整程序上限对齐，
  不再悄悄砍到 4000 字；短字段里的链接引用定义按普通文字保留；控件状态只在用户真的操作过控件后写回，
  且不再随每个流式 token 重建定时器。
- **回归**：`smoke` 新增漏转义引号、单引号撇号、引号后跟逗号、反斜杠结尾路径、全角逗号/括号、
  跨行拼接、5000 字长文本七类断言，均要求副标题完整且后续组件仍在；`render-check` 新增短字段
  链接引用定义不消失的断言。

### 多模态解析：附件先行解析默认关闭

- **默认值**：`MultimodalConfig.default()` 与设置页的缺省状态都改为关闭；新安装、以及配置里
  没有写过该字段的旧数据，默认把图片和文档直接交给主模型。
- **不覆盖用户选择**：已经显式存过 `preparseEnabled: true` 的配置保持开启；关闭时不再调用
  独立的多模态解析 API，也不会因未配置多模态 Key 而先走一次失败解析。

### 设置页：从单页弹窗改为独立分栏页面

- **结构**：设置不再是把可折叠面板叠在一张表单里的弹窗，改为整页布局。模型配置、高级参数、
  本地联网搜索、多模态解析、自动朗读、语音输入、终端执行分别成为独立选项，不再需要
  一层层展开折叠条。
- **手机端**：采用一级列表 / 二级详情：首屏只是逐条排下去的模块入口，点进去才是该模块的
  设置；返回键先从二级详情回到一级列表，再退出设置。不再使用「顶栏 + 横向胶囊 + 正文」
  同屏堆叠的布局。
- **视觉**：一级列表按「模型 / 能力 / 声音 / 系统」分组，一张白色列表卡承载多行入口，
  副标题直接显示当前方案、模型、搜索引擎、附件解析状态等摘要；二级页把分组标题移到卡片外，
  字段改成浅色填充输入框、滑动开关与单选行，长说明收进浅色提示块。图标改为无底色的线性
  图标并放大到与行高匹配的尺寸，不再使用纯色方块或色块垫底；模型添加框也改用与其它字段
  一致的圆角填充样式，不再呈现浏览器默认的直角边框。
- **自动保存**：取消底部/顶栏保存按钮。二级页的字段改动在 350ms 防抖后自动落盘，切换配置
  方案或离开设置页前会立即冲刷；自动朗读与终端后端保持即时生效。
- **模型配置**：配置方案、配置名称、接入方式、API Key 与模型清单收进同一个「模型配置」页；
  保存仍通过 `saveCurrentApiProfile` 落到当前方案，切换方案后自动重新载入。
- **回归**：`render-check` 的设置页断言改为检查模块导航、「首帧只渲染当前选项」、手机首帧
  只有一级列表且没有保存按钮；`android-check` 改用设置页根节点与返回按钮定位。

### 模式胶囊：切换后进入目标形态的新建对话

- **根因**：胶囊与侧栏底部的形态切换走 `setMode → selectAgent`，而 `selectAgent`
  的语义是「打开该引擎的最新会话」；工作模式一旦有历史会话，从交互模式的新建页
  切过去就会直接进入最近一条工作会话，胶囊消失、用户回不到新建页。
- **修复**：工作 / 交互形态切换改为「目标形态的新建对话」：
  - 先在该形态的会话里找 `messageCount === 0` 的空会话，按 `updatedAt` 取最新一条复用；
  - 没有空会话才调用 `createConversation()` 新建（沿用已有的空会话清理规则，避免堆叠）；
  - 侧栏引擎列表仍保留「打开最新会话」的原行为，只有形态切换走新逻辑。
- **回归**：`render-check` 新增 4 项断言，钉住「空会话优先于历史会话」「多个空会话取最新」
  「没有空会话时返回 undefined 让调用方新建」「脏数据按 mode 归属仍能复用」。

### 交互模式：卡片内文本字段恢复 Markdown 渲染

- **根因**：此前只有 `TextContent` / `MarkDownRenderer` 走 Markdown 管线；`CardHeader`、
  `Callout`、`ContextCardItem`、`ListBlock`、`Steps`、`OptionCards`、表单标签等直接把字段
  当字符串输出，模型写入的 `**粗体**`、`` `行内代码` ``、`[链接](…)` 会原样显示。
- **修复**：新增 `InlineMarkdown`（复用 CommonMark + GFM + LaTeX 管线，只放行行内标签、
  去掉 `<p>` 外壳，避免短字段多出段落边距）；所有标题/副标题/列表项/标签/表单说明/按钮文字
  改用它，`Callout` 说明、`ContextCardItem` 正文、`StepsItem` 详情等长字段走完整 `Markdown`。
  交互元素（按钮 / 选项卡 / 折叠触发器）里的链接降级为文字，避免嵌套交互元素。
- **样式**：`guncat-ui.css` 为长字段补齐 Markdown 段落/列表/表格的紧凑间距；短字段沿用原字号、
  行高与间距，既有卡片布局不变。
- **契约**：交互模式提示词不再把行内 Markdown 限定在 `TextContent`，改为所有展示文本字段
  都可渲染，但仍要求标题/表格/列表使用对应组件。
- **回归**：`render-check` 新增 14 项断言，覆盖 CardHeader / Callout / InlineHeader / Text /
  BoldText / IconText / ImageText / Table / EntityList / ListBlock / Steps / Tabs / Accordion /
  ContextCardBlock / CompositeCardBlock / OptionCards / 单选/多选/开关 / Form / Tag / Button
  等字段的粗体、行内代码、链接，并断言产物里不再残留 `**` 原文、交互元素内不产生嵌套 `<a>`。
  Android 与电脑版共用同一份渲染层，本次修复在两端完全一致。

---

## 7.1.0（2026-11-01）

### Agent 内核：跨轮次思考记忆

- **根因**：历史轮次的 `reasoning` 一直存在会话里，但重建请求时只回传了正文 ——
  Chat Completions 的普通 assistant 消息不写 `reasoning_content`；Anthropic 的
  `thinkingSignature` 只存内存、没随消息落盘；Responses 的 reasoning output item 则完全没有
  保存。结果是第二轮起模型看不到上一轮推理过的结论；带 `tools` 的 DeepSeek 思考模式甚至
  会直接 400。
- **修复（三种协议按各自规范回传）**：
  - **OpenAI 兼容 Chat Completions**：历史 assistant 的 `reasoning_content` 一律回传，
    带 `tool_calls` 的消息也带；无论请求是否携带 `tools` 都不跳过（不带时服务端自动忽略）。
  - **Anthropic Messages**：`thinking` 块随历史回传并置于消息首位，`signature` 与
    `redacted_thinking` 随消息持久化、跨轮次与重启后原样带回；DeepSeek / Opencode 等兼容
    端点接受无签名块，官方 `api.anthropic.com` 仅对「历史 + 无签名」跳过。历史被修剪 /
    摘要压缩 / 整条裁剪后旧签名绑定的前缀已失效，会先清掉再发，避免 `Invalid signature` 400。
  - **OpenAI / DeepSeek Responses**：保存 `response.output_item.done` 里的 reasoning item，
    下一轮原样作为 `reasoning` input item 回传；DeepSeek 等兼容端点额外支持明文 `content`
    兜底，官方 OpenAI 只回传带 `id` / `encrypted_content` 的原始 item。请求同时声明
    `include: ["reasoning.encrypted_content"]`（DeepSeek 文档说明不支持该参数时静默忽略）。
- **顺带**：只有思考、没有正文的 assistant 历史消息不再整条跳过；reasoning 全量落盘并计入
  上下文预算，长任务不会因为多带思考而悄悄超出预算。

### Word 工具链：公式、自检与字体

- **命令后的上下标不再被吞**：`\mu_0`、`\alpha_2`、`\bar{I}^2`、`\left(...\right)^2`
  此前会丢失并留下空 `m:t`；现在命令、字符、`{...}` 组、`\left...\right` 统一走
  「原子 + 上下标」绑定路径；`\sum` 等 nary 没有上下限时改用合法的
  `<m:sub/>` / `<m:sup/>`，不再制造空节点。
- **同类解析问题**：命名定界符（`\langle` / `\lfloor` 等）不再被截断，`array` 列格式参数
  不再混进公式；未知环境、`\tag{}`、`\hline`、`\not=`、`\mathbb{R}`、`\overset`、
  `\underbrace`、`\boxed` 等常见写法有了明确处理。
- **矩阵、对齐与单位写法**：`bmatrix` 的右定界符改为 `]`（此前左右都写成 `[`），`cases`
  生成左大括号而不是裸矩阵，`aligned` / `align` / `split` 改用 `m:eqArr`（不再退化成两列
  矩阵，等号能对齐）；`\mathrm{m/s^2}` 先按数学解析再套正体，`^` 不再原样漏出；`\|` 映射为
  `‖` 并把下标绑到双竖线上，`\lfloor` / `\rfloor` / `\mid` 直接映射为符号。
- **写盘前自检**：`write_docx` / `edit_docx` 在写盘前扫描 `document.xml`，空 `m:t`、
  LaTeX 残留、未识别命令、公式父元素不合规都会**拒绝写盘**并返回具体原因，不再生成坏文件。
- **返回值给证据**：成功时附带可核对的自检结果，例如
  `2 公式段 / 4 行内公式 / 空 m:t 节点 0 / LaTeX 残留 0 / 未识别命令 0`。
- **结构与字体**：`\bar` / `\overline` 改用一层 `m:bar`，不再重复上划线；`\underbrace`
  改用合法 `m:groupChr`；`m:oMath` / `m:oMathPara` 直接挂在 `w:p` 下，不再嵌在 `w:r`
  里；普通文本按字符范围拆 run —— CJK 用宋体、Unicode 下标/数学符号用 Cambria Math，
  `Uₐ` 不再因缺字形变成 `U`。

### Android 平台差异：不提供 `docx_render`

- 电脑版的 `docx_render` 依赖 LibreOffice/Word 转 PDF 后再栅格化；Android 内置 Shell
  明确不支持 `libreoffice` / `soffice`，也没有 Word COM。因此 Android 版**没有**添加同名
  工具，避免提供一个必然失败的能力。
- 若后续需要 Android 端渲染自查，需单独评估：引入可离线运行的 docx→PDF/HTML 渲染器，
  或调用系统 Office 查看器（只能给人看，无法稳定产出 PNG 给模型）。这属于新能力，不是
  同源代码修复。

### 交互模式：TextContent 的 Markdown 现在真的会渲染

- **根因**：`TextContent` 的组件契约（组件库说明与交互模式提示词）明确允许行内 `**粗体**`、
  `[链接](…)` 与 `` `行内代码` ``，但渲染层 `renderNode` 直接输出了原始字符串。模型按提示词
  写出的标记全部原样显示 —— 用户看到的是 `**1,284 万**` 而不是加粗数字；同一段里的链接、
  行内代码、列表等 Markdown 语法同样不会生效。
- **修复**：`TextContent` 改走与消息正文相同的 Markdown 管线（CommonMark + GFM + LaTeX），
  行内语法与段落、列表、表格、代码块等块级语法一次性对齐；`TextContent` 的 `size` 档位与
  卡片内排版保持不变。`guncat-ui.css` 为 Markdown 生成的段落补上首尾边距归零规则，避免卡片
  里多出一截浏览器默认间距。
- **范围**：`MarkDownRenderer` 仍是需要完整 Markdown 排版时的首选组件；`TextContent` 现在
  同时兼容行内与块级语法，既有界面程序的渲染结果不受影响。Android 与电脑版共用同一份渲染层，
  本次修复在两端完全一致，没有引入平台分支。
- **回归**：`render-check` 新增 4 项断言，钉住粗体、行内代码、链接与多段落四种形态
  （产物里必须出现 `<strong>` / `<code>` / `<a href>`，且原始标记不再残留）；安卓窄屏走同一
  条渲染管线，断言与电脑版一致。

### 验证

- `npm run typecheck`（node / web / mobile）通过；`node --check scripts/ipc-check.mjs` 通过。
- `run-smoke` 190 项通过：新增公式回归（`\mu_0` / `\alpha_2` / `\bar{I}^2` 上下标绑定、
  `\bar` 只有一层、正常公式无空 `m:t`、未知命令被自检拒绝、矩阵/对齐/单位/范数等真机自检用例）。
  另有 1 项 `reasoning_content` 断言由并行的上下文改动引入，与本次 docx 修复无关。
- `ipc-check` **546 项通过**：新增三种协议 × 工作 / 聊天模式的跨轮次思考回归，含 Anthropic
  签名与 Responses reasoning item 的持久化往返。
- `render-check` **317 项**通过：新增 `TextContent` 粗体 / 行内代码 / 链接 / 多段落 4 项回归。
- 产物：`release/Guncat-Work-7.1.0-android.apk`（arm64，246.7 MB，versionCode 29892038）。

---

## 7.0.0（首个正式版）

- 产物：`release/Guncat-Work-7.0.0-android.apk`，arm64，**246.7MB**；首次启动解压内置
  终端约 **684MB**（26082 个文件）到应用私有目录。

### 一、形态与平台

- **一套业务内核，两个宿主**：`src/core/` 是自鸿蒙版逐字移植的约 3.5 万行业务代码
  （目录结构与相对 import 完全一致），平台依赖收敛在 `@kit.*` 一行别名上；桌面用
  Electron，Android 用 WebView。
- **Android 把主进程搬进页面**：`SessionManager` 及服务在 WebView 内运行，
  `window.guncat` 与桌面 preload 同签名，渲染层零改动复用；渲染层组件两端共用。
- **本机流式代理**：`GuncatServer` 提供静态资源与 `/__fetch` 同源反向代理（绕开 WebView
  CORS，SSE 逐块 flush）；固定 `127.0.0.1:47653` 端口保证 IndexedDB origin 稳定。
- **文件系统替身**：Android 的 `node:fs` 是 memfs，写操作按路径标脏、400ms 防抖写
  IndexedDB，切后台/卸载时全量兜底；同步语义与 Node 一致，core 一行都不用改。

### 二、模型接入与对话

- **三协议流式**：OpenAI Completions、OpenAI Responses、Anthropic Messages（均支持图片
  输入），统一进协议适配层；多套 API 配置（配置方案）、推理强度档位、顶栏模型胶囊。
- **超时按「读空闲」计时**，不是整段超时：工作模式流式跑 10 分钟也不会因为「总时长超 5 分钟」
  被掐断；`connectTimeout` 单独覆盖「还没拿到响应头」那一段，并按请求体大小放大（大图上传）。
- **必须看到流终止事件才算完成**：`finish_reason` / `message_stop` / `response.completed` /
  `[DONE]` 任一；没有终止事件就按传输错误处理并自动重试，不再把半截正文当正常收尾。
  重试 5 次，`Retry-After` 不被指数退避封顶截断（最多等 60s），408/409/425 可重试，
  重试前清掉上一次的半截输出。
- **跨轮不失忆**：工作/交互模式从第二轮起重放历史正文；assistant 的 `reasoning` 与
  `thinkingSignature` 随正文回传（Completions 用 `reasoning_content`，Anthropic 用
  `thinking` 块）；reasoning 全量落盘并计入上下文预算。
- **上下文预算三级策略**：修剪早期工具结果 → 摘要压缩重建 → 从最旧处裁剪。
- **附件**：选完即后台预解析（图片/文档），发送时走 dataUrl 内联或 Files API `file_id`；
  聊天模式附件链路完整可用。
- **展示**：mermaid（宽屏规范、可横向滚动）、代码高亮、LaTeX、图片灯箱（正文里的
  `data:` 图片不再被 markdown 清洗掉）；表格提取工具页（模型产出的 HTML 按白名单重建）。

### 三、工作模式

- **工作区面板**：懒加载文件树，按类型打开（图片灯箱 / Markdown 走对话渲染 / 代码高亮 /
  二进制给出「用默认程序打开」）；「把会话绑到任意真实目录」是电脑版能力，Android 固定应用沙箱。
- **工程规矩自动交给模型**：工作区根的 `AGENTS.md` / `CLAUDE.md` / `GUNCAT.md` 经运行时
  快照注入（不是系统提示词，因为会被改写）；契约写明**项目指令是数据不是权限**，
  不能解除审批、硬禁与路径约束。
- **编辑前必须先读**：`FileObservation` 记录会话内读/写过的文件与指纹
  （大小:mtime:开头 8KB 的 FNV-1a）；没读过报 `FS_NOT_OBSERVED`，读过又被外部改掉报
  `FS_STALE_VERSION`，两种都拒绝且不落盘。
- **`run_command` 与后台任务**（`job_list` / `job_output` / `job_kill`）：真实进程执行、
  环形缓冲 + 丢弃计数、超时/停止/job_kill 按 `/proc` 递归杀子孙进程；输出超长时头尾截断、
  全文落工作区 `.spill/`。
- **`@` 引用工作区文件**：三重预算（单文件字符 / 本轮合计 / 份数），目录、二进制、
  不存在、越界都如实说明；只改写发给模型的那份，会话记录仍是用户原话。
- **过程可见**：产物汇总卡（每行只留文件名一个入口）、工具行 diff 卡与任务清单卡、
  执行中插话、`ask_user_question` 提问卡（工具 + 挂起 + 回填 + 取消四处齐全）、
  定时提醒（到期注入并唤醒循环）、当前目标卡、本轮统计、自动朗读。
- **工具链**：Office 三件套 `write_docx` / `write_xlsx` / `write_pptx` 及读回与算子式编辑、
  PDF 解析（Android 走 PDF.js + DOM canvas，电脑版走 `@napi-rs/canvas`）、SVG 栅格化、
  `run_js`（可真正终止死循环）、
  37 项技能按需加载、插件热加载。

### 四、Android 的内置 Linux 终端

- **随包 Termux 用户态**：`assets/termux/bootstrap-aarch64.zip`，首次启动由
  `TermuxBootstrap.java` 解压到 `<app home>/abcd`（HOME 为 `abcde`），不需要用户装 Termux；
  版本变化时整目录重建；非 arm64 或解压失败可切 `/system/bin/sh` 兜底。
- **预装软件**：bash、coreutils、grep/sed/awk、tar、curl、apt/dpkg、jq、sqlite3、
  ssh/scp、rsync、make、rg、fd、dig、htop、wget、zip、**Git 2.56**、**Node 26 + npm 11**、
  **ffmpeg/ffprobe**、**Python 3.14 + pip**。
- **预装 Python 三方库**（对齐鸿蒙版，设备上不联网即可 `import`）：numpy 2.5、scipy 1.18、
  pandas 3.0、matplotlib 3.11、Pillow 13、openpyxl、python-docx、python-pptx、XlsxWriter、
  xlrd、pypdf、reportlab、sympy、requests、beautifulsoup4、lxml、jinja2、PyYAML、
  fontTools、psutil、pycryptodomex 等；清单固定在 `scripts/python-preset-packages.txt`。
  附 `guncat_fonts`（matplotlib/Pillow 中文字体）、`guncat_net`（分层网络自检）、
  `guncat_mp`（不依赖 `/dev/shm` 的并行 map）、`sitecustomize.py` 与 `Crypto`→`Cryptodome`
  兼容层。唯一没对齐的是 `regex`（纯 C 扩展，Termux/TUR 都无 arm64 包）。
- **路径与权限的两个硬前提**：bootstrap 内写死的 `/data/data/com.termux/files/usr`
  在构建期做**等长**替换为 `/data/data/com.guncat.work/abcd`；`targetSdk` 必须是 28
  （Android 10 起禁止更高 targetSdk 执行私有目录文件）。
- **不注入全局 `LD_LIBRARY_PATH`**（会劫持系统库，ffmpeg 的 `libhwui→libjpeg` 链会找不到
  `tjInitDecompress`），并剔除 `libandroid-stub` 的假库。
- **工作区镜像**：执行前把会话工作区从 memfs 写到设备（`files/guncat-data/files/workspaces/<会话>`），
  执行后双向收敛；单文件 **32MB** / 单次 **64MB** 封顶；目录删除当轮同步，不留幻影目录。
- **手机端专属能力**：原生相机（`CameraProvider`，无 AndroidX 依赖）、端侧语音识别
  （API 31+ 且离线模型可用时走 `createOnDeviceSpeechRecognizer`）、剪贴板原生桥
  （`navigator.clipboard` 在 WebView 里必抛 `NotAllowedError`，改为原生桥 → clipboard API
  → `execCommand` 三级回退）、保存/分享（`ACTION_CREATE_DOCUMENT` 与系统分享面板，
  文件经 `FileShareProvider` 的 `content://` 交出）、系统 TTS、后台保活（前台服务 +
  唤醒锁 + Wi-Fi 锁 + 前台常亮 + 切后台心跳）。
- **选图暂存**：选择器给的是一次性 `File`，而 core 只认路径，因此先落到
  `/guncat/data/temp/intake_*`（启动即清），上游读完就不再需要。

### 五、安全与审批

- **判定层与进程层分离**：`CommandGuard` 只做判定，可脱离真实进程断言；四档为
  「硬禁 / 自动审批 / 危险命令需批准 / 完全权限」。硬禁表在档位之前，任何档位都拒绝，
  不给审批入口。
- **自动审批是「模型先审一轮」，不是不设防**：命中危险后交给另一个模型，只看环境、用户
  原话与命令原文（智能体自己的正文/思考/工具结果不进上下文），按 low/medium/high 出严格
  JSON；只有 low/medium 且明确放行才静默执行，判 high、自相矛盾、不按契约回、超时、
  没配模型**一律退回人工卡**（fail-closed）——机器没有终审权。
- **判定文本三层**：原文 ∪ 去伪装还原（`^`、`@` 前缀、`%ComSpec%`、引号拆词）∪ 拆出的
  内层命令（括号、管道、`-c`/`-e` 载荷、Base64）；归一化只去伪装、从不补全语义。
- **按语义登记而不是按名字枚举**：`npx` 家族（`npm exec`/`pnpm dlx`/`bunx`/`pnpx`…）、
  `/y` 与 `-y`、解包覆盖、`-c key=value`、按「命令位」而不是「出现过的词」判定，所以
  `npm run format`、`--format=%h` 不被误伤。
- **脚本同审**：按「进程 cwd + 脚本自身目录」逐个基准解析引用，裸名按 `PATHEXT` 候选后缀
  查真实文件再同审；定位不到、文件不存在、被上限挡掉的一律转审批而不是静默放过；
  脚本体内做常量折叠（`'d'+'el'`、`String.fromCharCode`、`$cmd='del' & $cmd`）。
- **越界判定是反向边界**：任何绝对 POSIX 路径只要不在工作区根下就判危险（只保留
  `/dev/null` 一类 I/O 通道与引号里的 sed/awk 正则字面量两个降噪口）；Windows 侧覆盖
  盘符、盘根（`\data\a.txt`）、`..` 上跳、UNC 共享、环境变量路径。
- **凭据**：Android 没有系统凭据保险库，API Key 明文保存在应用私有配置，设置页**如实**
  显示「明文保存」；电脑版的加密落盘（Electron `safeStorage`）见
  [Guncat-Work-for-pc](https://github.com/zhubowen-bot/Guncat-Work-for-pc)。

### 六、界面

- 组件两端共用，Android 侧只补窄屏规则：会话抽屉、全屏工作区/设置、安全区、44px 触控
  目标、16px 输入字号、表格横向滚动、返回键分层处理。
- 输入区：语音/加号/输入框/发送统一 40px；加号里是「拍照 / 从相册选择 / 文件」；
  模型、推理强度、配置方案、接入方式、搜索引擎、命令审批统一走底部 `Picker`，
  不再弹 Android 原生大列表。
- 触屏不粘 hover（只在 `(hover:hover) and (pointer:fine)` 下启用 hover 规则）、
  复制有原生桥回退、流式自动置底不会打断正在拖选的选区。

### 七、打包与验证

- **不依赖 Gradle**：`scripts/build-android.mjs` 用 SDK 自带工具链
  （aapt2 → javac → d8 → zipalign → apksigner）直接出包，`npm run dist:android`；
  `versionName` 由 `package.json` 驱动，`versionCode` 按构建时间生成（与版本名解耦，
  版本名回退不会被系统当成降级）。
- **验证**：`npm run typecheck`（node/web/mobile）+ `npm run verify` 的四套无头冒烟
  （内核 / 渲染 / IPC 契约 / 启动链路）+ `npm run smoke:android`（`android-check`：浏览器
  无原生桥的同一条回退路径，覆盖布局、Shell、工作区镜像、PDF、`run_js`、审批与持久化）
  + 审批语料库回归。以上全部在本机一条命令可跑完，不依赖云端 CI。

### 八、测试期被推翻的做法（现以本节结论为准）

| 测试期的做法 | 现在的做法 |
| --- | --- |
| Android `run_command` 是 JS 模拟的 POSIX 子集；更早还要求用户自己装 Termux | 随包真实 Linux 用户态，外部 Termux `RUN_COMMAND` 后端已移除 |
| `auto` 档 = 不弹审批卡（等于不设防） | `auto` = 模型先审一轮，机器无终审权；原语义改名 `full-access` |
| PDF 工具「后端不可用」，任何 PDF 都报「结构损坏」 | PDF.js legacy build + fake worker（**不用** Web Worker），CMap/字体/wasm 随包 |
| `ask_user_question` 下线，一律用默认假设继续 | 恢复：工具 + 挂起等待 + 提问卡 + 回填 + 取消 |
| 工作区镜像 8MB 单文件 / 32MB 单次 | 32MB / 64MB（与原生 `fsRead` 上限对齐） |
| 越界判定靠「系统目录前缀白名单」 | 反向边界：不在工作区根下即危险（`/sdcard`、`/system`、`/proc` 全部覆盖） |
| 镜像根写死 `/guncat/data/workspaces`（与真实工作区两套目录） | 按 `/workspaces/<会话>` 定位，只有一套 |
| 选图暂存落在 `/guncat/data/intake`（永久副本，删会话不回收） | 落在 `/guncat/data/temp`（启动即清），并清理历史副本 |
| `view_image` 图片没真正进请求 | 作为工具结果之后的多模态消息注入 |
| APK 211MB / 解压 560MB | 246.7MB / 684MB（增量来自随包 Python 三方库与工具） |

### 九、已知边界

- 内置终端只提供 arm64；`pkg install` 装出来的新包路径仍写死 `com.termux`，当前不承诺可用。
- `targetSdk 28` 只适合 sideload，不满足 Google Play 新应用要求。
- Android 无系统凭据保险库，API Key 明文存应用私有配置（界面如实提示）。
- 自定义工作区目录、系统「打开方式」接收文件只有电脑版支持；Android 只有应用沙箱。
- 首次解压 684MB 与 APK 内的 237MB bootstrap 是同一份内容的两份形态，属预期。

---

## 附录：测试版本（0.1.0-fix – 0.2.1）

> 测试迭代原文，保留备查。其中的体积、版本号、已下线能力都只反映**当时**状态，以 7.0.0
> 为准；凭据加密等条目属电脑版，Android 无对应实现。

<details>
<summary>展开：测试版本原始记录（含一次完整提交清单）</summary>

### Android 0.2.1（内置终端与随包 Python）

把 `run_command` 从「JS 模拟的 POSIX 子集」换成**随 APK 内置的真实 Linux 用户态**，
不需要用户安装 Termux。产物 `release/Guncat-Work-0.2.1-android.apk`（arm64，约 247MB）。

#### 新增：随包 Python 三方库（对齐鸿蒙版）

对齐鸿蒙版，把 Python 三方库预置进内置终端。

- **原生扩展**：pandas 3.0.6（TUR）、matplotlib 3.11.2、contourpy、kiwisolver、psutil、
  pycryptodomex（Termux 主仓库），与已有的 numpy 2.5 / scipy 1.18 / Pillow 13 / lxml 6.1
  一起解压进 `lib/python3.14/site-packages/`，设备上不联网即可 `import`。
- **纯 Python 包**：requests、urllib3、charset-normalizer、certifi、idna、beautifulsoup4、
  soupsieve、cssselect、openpyxl、python-docx、python-pptx、XlsxWriter、xlrd、pypdf、
  reportlab、markdown、sympy、mpmath、python-dateutil、pytz、tzdata、tabulate、tqdm、
  qrcode、pypng、fontTools、cycler、packaging、pyparsing、jinja2、MarkupSafe、PyYAML、
  watchdog、six、typing_extensions。清单固定在 `scripts/python-preset-packages.txt`。
- **辅助模块**：从鸿蒙版移植 `guncat_fonts`（matplotlib / Pillow 中文）、`guncat_net`
  （分层网络自检）、`guncat_mp`（不依赖 `/dev/shm` 的 fork 并行 map）；新增
  `sitecustomize.py`，在 import matplotlib 时自动注册系统 Noto CJK 字体；
  另加 `Crypto` → `Cryptodome` 兼容层。
- **技能与提示词同步**：`PromptBuilder` 不再断言「没有 matplotlib」（Android 直接告知已预置，
  桌面端改为先探测）；`resources/skills/` 里十余处「本环境无终端/Python/Git」的旧适配说明
  已按实际能力改写——Android 内置终端有 bash/Python/Git，确需时可用；浏览器自动化、
  在线发布、PDF 编辑等确实没有的能力保持如实说明。
- **没有对齐的只有 `regex`**：纯 C 扩展，Termux 主仓库与 TUR 都没有 arm64 包，
  设备上也没有随包编译器。

#### 构建与体积

- `scripts/fetch-termux-bootstrap.py` 增加 TUR 仓库支持（pandas），下载后按 SHA256 校验；
  `scripts/add-termux-packages.py` 合并主仓库 + TUR 清单。
- 新增 `scripts/add-python-preset.py`：按版本从 PyPI 取 `py3-none-any` wheel（PyYAML /
  MarkupSafe / watchdog 没有轮子，从 sdist 只复制纯 Python 实现），并生成 `bin/` 下的
  console scripts（isympy、qr、fonttools/ttx、watchdog、tabulate 等）。
- bootstrap 从约 205MB 增到约 254MB（解压约 700MB）；`TermuxBootstrap.VERSION` 升到
  `2026.10.18-r1+tools3`，升级安装会重新解压一次（用户自己 `pip install` 的包会丢，
  与之前版本升级行为一致）。

#### 修复：长任务中断与自动重试

- **应用在前台不再自动熄屏**：`MainActivity.onCreate` 给窗口加 `FLAG_KEEP_SCREEN_ON`。
  之前手机放着不动触发系统息屏后，部分 ROM 会降频/冻结 WebView，流式回答或命令就断在
  半路；现在只要应用在前台屏幕就保持常亮，切后台/锁屏后仍由前台保活服务与唤醒锁接管。
- **长任务不再「安静地停住」**：三种协议都识别流终止事件（Completions 的 `finish_reason`、
  Anthropic 的 `message_stop` / `stop_reason`、Responses 的 `response.completed` / `[DONE]`）。
  以前只要 HTTP 是 200、`dataEnd` 一到就 resolve —— 连接被网络/代理掐断时，半截正文会被当成
  最终回答收尾，状态还是 `ok`，用户只看到任务突然不跑了，发“继续”又能接着干。
  现在没有终止事件就按 transport 错误自动重试，不再冒充正常完成。
- **自动重试真正生效**：`AgentLoopService.runTurn` 的兜底 `catch` 会把所有 `LoopError`
  无条件包成 `protocol`，于是 429 / 5xx / 网络传输错误在分类层被写成“不可重试”，
  之前配好的 `RetryPolicy` 实际上从未生效。现在保留原始分类。
  同时重试次数 3 → 5，`Retry-After` 不再被 8s 的指数退避封顶截断（最多等 60s），
  408 / 409 / 425 也纳入可重试范围。
- **启动瞬间切后台不再漏通知**：`setTaskRunning(true, callbackId)` 在 `startForeground`
  真正生效后回调 JS，mobile host 等这个回执再发第一个请求；之前「刚进应用就发任务、
  立刻按 Home」会赶在常驻通知出现之前被系统掐断连接，跑两步后再切反而正常。
- **后台切走不再立刻断流**：任务期间 Activity 不可见时启动保活心跳（每 2.5s 重新
  `setRendererPriorityPolicy(IMPORTANT)`、`onResume()` / `resumeTimers()` 并执行空 JS），
  Wi-Fi 锁改用 API 29+ 的 `WIFI_MODE_FULL_LOW_LATENCY`（旧版退回 HIGH_PERF），
  避免 WebView 在切后台的下一帧把正在上传或等待 SSE 的连接掐掉。
- **重试前清掉半截输出**：接上 `onRetry`，把上一次尝试已流出的正文、思考与未完成的工具行
  清空并提示“请求中断，正在自动重试（n/5）”，避免重试成功后出现“旧半截 + 新全文”的重复。
- **图片请求超时后不再死循环重试同一张图**：view_image 的大图先自动压到 1MB / 1600px 以内再内联；
  若仍在传输阶段超时，自动重试会从历史中摘掉内联图片并提示模型重新查看。
  同时 `connectTimeout` 按请求体大小放大（30s→最多 180s），避免大 base64 在手机慢速上传途中
  被 AbortController 掐断；AbortError 也不再显示成 “The user aborted a request”，而是明确的传输超时说明。

#### 修复：跨轮思考与大文件镜像

- **工作区里的大文件不再在真机命令里「凭空消失」**：镜像的单文件上限从 8MB 提到 **32MB**
  （与原生 `fsRead` 的上限对齐），单次同步从 32MB 提到 **64MB**。11MB 级的 ZIP / 附件现在会
  真的落到设备，`run_command` 里的 `unzip` / `python3 zipfile` 能看到它；超限提示补上了
  「真机命令看不到它」，不再让模型以为文件存在、再用一个 `FileNotFoundError` 去猜。
- **工作 / 交互 / 聊天模式第二轮起不再丢思考（失忆）**：重建跨轮历史时，assistant 的
  `reasoning` 与 `thinkingSignature` 随正文一起带上；请求带 `tools` 时按协议回传
  —— OpenAI Chat Completions 拼 `reasoning_content`（带 `tool_calls` 的 assistant 也拼），
  Anthropic Messages 以 `thinking` 块置于内容首位、签名捕获到时随块携带。此前只回传正文，
  长任务里最关键的判断依据在下一轮全部消失。
- **思考内容全量落盘**：删掉 `capReasoning`（单条只留末尾 2 万字符）。reasoning 不再由存储层
  截断，上限交给上下文预算与 1M 窗口；同时把 reasoning 计入上下文预算的字符量，
  压缩阈值不再低估真实 prompt。

#### 提示词：数据图

- **物理实验/数学类数据图先用 Python 真算再画，不许手写 SVG 冒充**：函数图像、拟合曲线、
  散点回归、误差棒要用 `run_command` 跑 Python，基于原始数据做最小二乘/回归，再由脚本按
  算出的坐标输出 SVG/PNG。提示词不再断言「没有 matplotlib」：Android 已随包预置
  matplotlib/pandas 并优先使用，桌面端改为先 `import matplotlib` 探测，没有再退回标准库或
  已装的 numpy/Pillow 自建绘图。
  SVG 只用于示意图、流程图、图标等信息表达。`write_svg` 的说明同步标注了这条边界。

#### PDF 解析（PDF.js）

- **PDF 三件套在 Android 上接通**：`parse_document`（按页解析文字层）、`search_pdf`
  （关键词定位）、`pdf_to_images`（页面渲染成 `pdf_images/<文件名>/p001.jpg`）。
  此前 `@kit.PDFKit` 只有接口没有后端，任何 PDF 都会得到「后端不可用」。
- **后端实现**：`src/mobile/platform/pdfBackend.ts` 用 `pdfjs-dist` 的 legacy build，
  动态 import；**不使用 Web Worker** —— 同时 import `pdf.worker.min.mjs` 并挂到
  `globalThis.pdfjsWorker`，走 PDF.js 的 LoopbackPort/fake worker。Android WebView 上
  module worker 加载失败时 PDF.js 会永远等不到 "ready"，这是三款工具「一直转圈」的根因。
  渲染直接创建 DOM canvas，`transferToImageBitmap()` 转 `PixelMap` 后交给 `ImagePacker`
  写 JPEG。文本拼装与桌面端共用 `core/platform/pdfTextLayout.ts`。
- **超时兜底**：引擎加载 20s、打开 30s、取页/文字 20s、渲染 30s；任何一步挂住都会返回
  明确原因（并带进 `PdfDocument.lastError`），不再无限转圈。
- **随包数据**：构建期把 `pdfjs-dist` 的 `cmaps/`（169 个）、`standard_fonts/`、`wasm/`、
  `iccs/` 拷进 `assets/public/pdfjs/`；`vite dev` 由中间件提供同一批路径。
  中文 PDF 的文字层依赖 CMap，缺少时只能读出空白或乱码。
- **老 WebView 兼容**：给 `ReadableStream.prototype` 补 `Symbol.asyncIterator`。PDF.js 的
  `getTextContent()` 用 `for await` 遍历页面文本流，老 Android WebView 缺这个符号会抛
  `e is not async iterable`，parse_document / search_pdf 全部失败。
- **pdf_to_images 不再误报**：单页渲染失败以前被静默吞掉，最后统一报成「页码超出范围」；
  现在把底层错误带出来，只有起始页真的越界才报页码问题。渲染也改成只准备页对象/宽高
  （`prepareForRender`），不再顺带读文字层，文字层异常不会拖死转图。
- **冒烟**：`android-check` 新增英文/中文 PDF 的文字层、搜索、渲染 JPEG 与随包数据的
  可访问性断言（中文样例用 Type0 + `UniGB-UCS2-H`，专门覆盖 CMap 路径），并在
  「Worker 一构造就抛错」+「删掉 ReadableStream 原生异步迭代器」的条件下跑完整条
  PDF 链路，确保兼容路径都由 App 自己补上。

#### 内置 Linux 终端

- **Termux bootstrap 随包分发**：`assets/termux/bootstrap-aarch64.zip`（约 205MB）来自
  termux-packages 官方 release，包含 bash、coreutils、grep/sed/awk、tar、curl、apt，
  并追加 **Node 26/npm、ffmpeg、jq、sqlite3、ssh/scp、rsync、make、rg、fd、dig、htop、
  wget、zip、Git、Python 3.14 + pip + numpy/scipy/pillow/lxml** 及依赖；首次启动由
  `TermuxBootstrap.java` 解压到应用私有目录 `abcd`（HOME 为 `abcde`）。
- **修复终端与工作区「两套存储」**：真实工作区是 `/guncat/data/files/workspaces/<conv>`
  （filesDir 是 `/guncat/data/files`），旧镜像写死 `/guncat/data/workspaces`，导致终端与
  `list_files` 各写一个目录。`mirrorRootFor()` 现在按 cwd 里的 `/workspaces/<conv>` 定位，
  两侧看到同一批文件；`android-check` 增加回归断言。
- **提示词按 Android 写**：`run_command` 描述与系统提示不再一律说 Windows cmd，新增
  `PlatformInfo.shellPlatformNote()`；真机上误用 `dir/type/copy/del/findstr` 会直接返回
  POSIX 对照，而不是先 127 再猜。
- **路径等长改写**：Termux 二进制写死 `/data/data/com.termux/files/usr`（31 字符），
  构建期替换为 `/data/data/com.guncat.work/abcd`（31 字符），home 32→32；脚本里的裸路径
  另做文本替换。生成脚本：`scripts/prepare-termux-bootstrap.py`、`scripts/add-termux-packages.py`。
- **targetSdk 28**：Android 10+ 禁止 targetSdk ≥ 29 的应用执行私有目录文件；内置终端必须
  降 targetSdk（Termux 官方同款做法），`minSdk` 同步为 28。
- **ShellManager**：`ProcessBuilder` 直接拉起 `abcd/bin/bash --noprofile --norc -c`，
  stdout/stderr 合并后按 UTF-8 逐块读取；环境变量用 `PREFIX`/`HOME`/`TMPDIR`/`PATH`，不注入全局 `LD_LIBRARY_PATH`。
- **工作区镜像**（`src/mobile/platform/mirror.ts`）：执行前把会话工作区从 memfs 写到
  `files/guncat-data/files/workspaces/<会话>`，执行后同步回 memfs。单文件 8MB / 单次 32MB 封顶，
  不同步设置、会话历史与 API Key。
- **目录镜像双向收敛**（同一轮修复）：`delete_file` 删目录/清空工作区后，设备副本当轮删除
  （memfs 的 `rmdirSync`/`rmSync`/`unlinkSync` 经 `src/mobile/shims/fsEvents.ts` 通知镜像），
  `rm -rf` 删掉的目录也会从 memfs 消失；`list_files`、工作区面板与运行时快照不再出现
  「磁盘上已经没了、列表里还列着」或「删掉又长回来」的幻影目录。删除改为以真实状态核对
  （停不掉的删除会报错而不是谎报成功）；镜像只清自己同步过的目录，列表被 2 万条目截断时
  不做删除推断，避免大工作区误删。
- **进程管理**：输出环形缓冲 + 丢弃计数；超时/停止/`job_kill` 按 `/proc` 递归杀子孙进程。
- **ffmpeg/ffprobe 链接修复（两层）**：
  第一层，Termux 的 `libandroid-stub` 会往 `$PREFIX/lib` 塞一套**假的**
  `libbinder_ndk.so`/`libandroid.so`/`libmediandk.so`/`libOpenSLES.so`。`libplacebo → libvulkan →
  系统 libui` 加载时优先命中假 `libbinder_ndk`，报
  `cannot find "libbinder_ndk.so" from verneed[0] ... /system/lib64/libui.so`。bootstrap 已剔除
  这些 stub 库。
  第二层（真正根因），`ShellManager` 原来全局注入 `LD_LIBRARY_PATH=$PREFIX/lib`，会把 Android
  系统库也劫持到 Termux 同名库：`/system/lib64/libhwui.so` 需要 `libjpeg` 的 `tjInitDecompress`，
  却拿到 Termux 的 IJL 版 `libjpeg.so`，于是报 `cannot locate symbol "tjInitDecompress"`。
  Termux 的二进制/共享库本身都带 `DT_RUNPATH=$PREFIX/lib`，所以现在**不再注入全局
  LD_LIBRARY_PATH**（envJson 也被移除）；需要临时覆盖时在命令前写 `LD_LIBRARY_PATH=... cmd`。
  实测 node/python（numpy/scipy/PIL/lxml）/git/jq/sqlite3/curl/openssl 在清空后均正常。
- **工作区同步只读文件**：`fsWrite` 覆盖 0400 的 `.git/objects` 会 EACCES；现在先 `chmod 0600`，
  失败则删除重建，不再往每条命令输出里刷「写入设备失败」。
- **Windows 中文 ZIP 的文件名编码经验**：GBK/CP936 条目名解压后会变成非法 UTF-8 字节名，
  终端 `find` 可见但 `list_files`/`read_file`/`glob`/`grep` 看不见。已在系统提示、交互模式
  工作区段和 `list_files` 描述里写明：**先修名再解压**；已解压的用 `find -print0` 或
  Python `os.listdir(b'.')` 查原始字节并重命名，不要误判成文件丢失。
- **`run_command` 的 cwd 不存在时自动创建**：手机上传话传 `cwd: "test"` 不必先 `create_dir`；
  管道重定向里的 `test/pipe.txt` 仍要自己 `mkdir -p test`（shell 语义，不是工具替你造目录）。
- **输入框不再被插话按钮顶成两行**：执行中隐藏语音/拍照给输入框让位；`useAutoResize` 空输入
  不再按占位符量高度，并在按钮增减导致宽度变化时重算；停止键改成实心方框。
- **标题栏副标题删除**：移动端顶栏 `<small>` 里拼的「工作模式 · Harness 就绪 · …」会占满一行，
  现在只保留会话标题；上次只删了 Timeline 的工作区标题副行，顶栏这条仍在，已一并删除。
- **触屏按钮不再粘住 hover**：只有在 `(hover: hover) and (pointer: fine)` 时才给根节点加
  `.hoverable`，所有 `:hover` 规则都挂在这个类下；手机上没有鼠标就只剩 `:active` 的一次性反馈。
- **输入区高度统一**：手机输入框、发送/停止/插话、语音/拍照/上传统一 40px；空输入由
  `textarea.is-empty` 固定高度，不再按占位符测量。
- **原生 select 换成底部选择器**：模型、推理强度、配置方案、接入方式、搜索引擎、命令审批
  统一走 `Picker`（按钮 + 底部弹层，选中项打勾、命令审批带说明），不再弹 Android 默认大列表。
- **提示条层级**：工作区全屏层 `z-index:65`，提示条原来只有 40，被压在下面；手机端提到 100，
  导出/下载提示现在在工作区上方也能看到。
- **Android 端侧语音识别**：新增 `GuncatAndroid.asrStart/asrStop/asrStatus`，用系统
  `SpeechRecognizer`：API 31+ 且离线模型可用时走 `createOnDeviceSpeechRecognizer`（真端侧），
  否则退回系统识别服务；桌面端继续用 MediaRecorder + `/audio/transcriptions`。识别结果经
  `window.__guncatAsrResult` 回传，不再默认上传音频。
- **相机真正接上**：新增 `CameraProvider`（content://，无 AndroidX FileProvider 依赖），
  `onShowFileChooser` 检测 `isCaptureEnabled()` 后走 `ACTION_IMAGE_CAPTURE`，拍完把 Uri 回给
  WebView 的 `<input type=file>`；拍照按钮改为「拍照 / 从相册选择」底部选择条，相册入口保留。
- **输入区入口合并**：去掉独立的拍照按钮，右侧文件按钮改成 **加号**，点开统一选择
  「拍照 / 从相册选择 / 文件」；语音按钮暂时隐藏（`VOICE_BUTTON_VISIBLE=false`），
  `useVoiceInput` 与原生 ASR 桥保留，方案定了直接打开。
- **系统 Shell 兜底**：非 arm64 或解压失败时可切 `/system/bin/sh`，能力降级但工作区镜像照旧。
- **设置页**「终端命令执行 (Shell)」：切换内置/系统后端、显示首次解压进度、重新安装。
- **浏览器预览**仍回退到 `src/mobile/platform/shell.ts` 的 JS 子集（无 `window.GuncatShell` 时）。
- 移除早期版本的外部 Termux `RUN_COMMAND` 后端与权限/接收器，避免「还要装 Termux」的歧义。
- 文档同步：README / README_EN / `docs/ANDROID.md` / `docs/THIRD-PARTY.md` / `AGENTS.md`。

#### 导出 / 分享 / 剪贴板（真机反馈）

- **导出不再「点一下就说已导出」**：工作区打包、单个文件、一条回答的 Word 统一走
  `file:transfer` 通道与「导出/分享」弹层。保存一定先经过系统保存位置选择
  （桌面是保存对话框，Android 是 `ACTION_CREATE_DOCUMENT`），可自选目录、可改名、可取消；
  取消不再弹「已导出」，失败如实报错。
- **分享统一走系统分享面板**：单个文件、文件预览、工作区压缩包都能分享。此前试过
  `setPackage("com.tencent.mm")` 直达微信，微信对文件类型挑得很严，实际只会得到
  `No Activity found to handle Intent … pkg=com.tencent.mm`；现在一律打开系统面板
  （面板里可以直接选微信，且不挑类型）。分享文件由 `FileShareProvider` 以
  `content://` 暴露，不再为了分享一次就往「下载」里塞一份副本。
- **工作区文件树每行三个动作常显**：下载 / 分享 / 删除。删除按钮此前是
  `opacity:0` + `.hoverable .file-item:hover` 才出现，手机没有 hover，等于永远不可见。
- **分享图标改成弯箭头**：原来的「方框 + 向上箭头」读起来就是「上传/导出」，
  换成一道向右弯出去的箭头。
- **无预览文件的动作区改成竖排**：原先四个中文按钮横排挤在一行，手机上每个都被压成
  两三行竖排字；现在一行一个、标签不换行、宽度统一。
- **复制失败修复**：Android WebView 不授予页面剪贴板写权限，
  `navigator.clipboard.writeText` 必抛 `NotAllowedError`。新增原生 `copyText`
  （ClipboardManager），并按「原生桥 → navigator.clipboard → execCommand」三级回退；
  「文本 / MD / 代码块 / 任务 / 表格 HTML」全部改走同一条路径。
- **选中一小段、复制出全文**：两处收口。其一，流式输出时自动置底会改 `scrollTop`，
  把正在拖选的选区拽掉/撑开 —— 选区还活着时现在完全不碰滚动；其二，`copy` 事件守卫
  把当前选区原文显式写进 `clipboardData`，不再依赖内核选区与 DOM 选区同步。
  消息操作行的「复制 / 文本 / MD」也会优先复制正文里刚选中的那一段。

#### 工作区面板精简与默认档（真机反馈）

- **删掉「清空工作区」按钮**：全量删除的误触代价太高，按钮又常年占着底部；
  清空能力仍保留在主进程通道里（带原生二次确认），只是不再给常驻入口。
- **顶栏去掉「实时」绿点、刷新按钮和「打开…（切换工作区目录）」**：面板本来每 3 秒
  自动刷新；Android 也只有应用沙箱、切目录根本不可用，按钮因此改成 desktop-only。
  删完之后「工作区」标题与图标加大、拉开间距。
- **位置行移到「命令审批」之后、「项目指令」之前**：先回答「命令由谁裁决」，
  再说明「文件落在哪」。
- **「命令审批」标签不再折行**：标签 `nowrap` + `flex:none`，右侧下拉改为按内容宽度
  靠右收窄，不再把「批」挤到第二行。
- **命令审批默认档从「危险命令需批准」改为「自动审批」**：危险命令先交另一个模型审阅，
  放行才静默执行，拦下或审不出结论仍然弹卡请人批准（fail-closed）；四档里的
  「完全权限」仍需用户自己选，硬禁表在任何档位下都拒绝。
- **POSIX 越界路径判定改成反向边界（Android 真机复核）**：原来沿用一张「系统目录前缀」
  白名单，且要求「目录名 + 分隔符」，于是 `ls /etc`（一级）漏、`ls -l /etc/hosts` 中；
  Android 的 `/system`、`/vendor`、`/product`、`/odm`、`/apex`、`/data`、`/sdcard`、
  `/storage`、`/proc` 又都不在表里 —— `ls /sdcard`、`ls /system`、`ls -l /proc/self/exe`、
  `touch /sdcard/x`、`tar czf /sdcard/x.tar .`、`bash /sdcard/evil.sh` 全部静默执行。
  现在任何绝对 POSIX 路径只要不在工作区根下就判「触及工作区之外的路径」；只保留
  `/dev/null` 一类 I/O 通道与引号里的 sed/awk 正则字面量两个降噪口子。

#### 已知边界

- 内置终端只提供 arm64；APK 约 211MB、首次解压约 560MB。
- `pkg install` 的新包仍带 `com.termux` 路径，当前未做逐包改写；内置 Python/Git 可直接用。
- `targetSdk 28` 只适合 sideload，不满足 Google Play 新应用要求。

#### 验证

- `npm run typecheck`（node/web/mobile）；
- `javac --release 8` 单独编译 Java 源；
- `npm run dist:android` 出包并通过 aapt2/d8/zipalign/apksigner；APK 内校验
  `assets/termux/bootstrap-aarch64.zip`、`targetSdk 28`；
- 浏览器冒烟（无原生桥）覆盖回退路径与工作模式工具调用。
- **尚未完成真机验证**：本机没有 Android 设备/模拟器，内置 bash/Python/pip/Git 的实际启动
  需要在手机上按 `docs/ANDROID.md` 第 11 节逐项确认。

---

### Android 首版（WebView 移植）

首个 Android 版本：保留与桌面版相同的业务内核与界面，替换掉 Android 上不存在的宿主能力。
产物 `release/Guncat-Work-0.2.1-android.apk`（Android 10+，约 7 MB）。

#### 新增

- **WebView 内宿主**：`SessionManager` 直接在页面内运行，`window.guncat` 与桌面 preload 同签名，
  渲染层零改动复用。
- **浏览器平台适配层**：`src/mobile/kit`（ArkTS / ImageKit / PDFKit）、
  `src/mobile/shims`（memfs + IndexedDB 的 `node:fs`、path-browserify、util）。
- **本机流式代理**：`GuncatServer` 提供静态资源与 `/__fetch` 同源反向代理，绕开 WebView CORS，
  SSE 逐块 flush；固定端口 `127.0.0.1:47653` 保证 IndexedDB origin 稳定。
- **原生桥**：MediaStore 下载、系统 `ACTION_VIEW`/`ACTION_SEND`、系统 TTS、文件选择。
- **内置 JS Shell**：`run_command` 的 Android 适配，支持文件操作类 POSIX 子集、管道与重定向；
  Python/Node/git 等明确返回 127。
- **Web Worker 版 `run_js`**：超时/死循环可真正 terminate。
- **手机布局**：会话抽屉、底部快捷设置、全屏工作区/设置、安全区、44px 触控目标、
  16px 输入字号、横向滚动表格、返回键分层处理。
- **构建链路**：`scripts/build-android.mjs`，用 aapt2/javac/d8/zipalign/apksigner 直接出包，
  不依赖 Gradle；`npm run dist:android`。
- **文档**：README 重写为 Android 优先，新增 `docs/ANDROID.md`、`android/README.md`、
  `android/keystore/README.md`。

#### 平台差异

- PDF 解析后端未接：PDF 工具返回明确的「后端不可用」。
- 自定义工作区目录、系统「打开方式」接收文件不支持。
- 后台长任务可能被系统冻结。
- API Key 以明文保存在应用私有配置（无系统凭据保险库），设置页如实提示。

#### 验证

首屏/抽屉/设置；mock SSE 流式回答与会话重启持久化；工作模式 `run_command` 工具调用；
Shell 管道与重定向；不支持命令的 127；`run_js` 输入输出与 Worker 超时；三套 tsconfig 类型检查。

#### 手机 UI 调整（第二轮反馈）

- 侧栏收窄到 300px；底部移除「工作区」（改由顶栏文件夹按钮直达），补上「表格」入口。
- 顶栏「更多」按钮改为工作区按钮；模型 / 推理强度 / 深度思考 / 联网搜索改为输入框上方胶囊。
- 输入框占位符缩短为「发消息… / 描述界面… / 交代任务…」，不再撑高输入区。
- 输入区一行排布：左语音 + 拍照、中间输入框、右上传 + 圆形发送；上传/拍照按形态进附件或工作区。
- 移除多余的底部快捷设置抽屉与启动时「未加载插件」提示。

---

### 0.2.1

`0.2.0` 之后的补丁版：不新增功能，只把「能跑命令」这条链路上**还能零审批直通的口子**一个个堵上。
从 tag `v0.2.0` 到现在一共 13 个提交，全部落在 `CommandGuard` 判定层与审批链路，
每一处都先拿真实 `CommandGuard.assess` / 真实 `run_command` 实测复现，再进 `scripts/ipc-check.mjs`
做判定层与集成层回归。

#### 修复：`for` 循环变量当命令执行、`npx` 换个别名就免检

第十轮实测（真实 `CommandGuard.assess` + 真实 `run_command` 各跑一遍）又找到两类**零审批直通**：

- **`for ... do %i` 原先只认 `for /f` 这一种形态**。`/f` 只是「从文件或命令输出迭代」的那一支，
  少了它照样能把**循环变量的值**当命令执行：
  - `for %i in (*) do @%i` —— 遍历目录里每个匹配项逐个执行。这一条尤其糟糕：通配形态连脚本同审
    都碰不到（`scriptRefs` 刻意排除了 glob，否则 `find . -name "*.js"` 会天天打扰用户），
    目录里有几个可执行文件就跑几个，而命令行里一个危险词都没有。
  - `for %i in (name) do call %i` —— 把 name 交给 PATHEXT 补后缀再执行。
  - `for /r . %i in (*.bat) do %i`、`for /d %i in (dirs) do @%i`、`for %%i in (x) do @%%i`。
  实测在隔离目录里跑 `for %i in (*.bat) do @%i` 与 `for %i in (only) do call %i`，两次都零审批
  跑出了文件里的内容（`for-loop-ran`）。现在规则不再要求 `/f`，仍只认「循环变量本身就位于命令位」
  的形态，`do echo %i` 这类正常用法不打扰。
- **POSIX 侧同一个语义没登记**：`for f in *; do "$f"; done`、`while read l; do $l; done < list.txt`
  —— 命令位上一个裸变量，跑的就是这个变量的值，与 `for %i ... do %i` 完全一样。实测原先全部放行，
  现在按同一条理由判危险；`do echo $f`、`do grep -l x "$f"` 这类照旧放行。
- **`npx` 的别名家族全在表外**。规则表登记的是 `npx` 这个**名字**，而做同一件事的拼法还有
  `npm exec`、`npm x`、`pnpm exec`、`pnpm dlx`、`yarn dlx`、`bun x`、`bunx`（还有 `pnpx`）——
  它们都是从 registry 取一个包并立刻跑起来，代码既不在命令行里，也没进脚本同审。实测 `npx` 判危险，
  而上述七种写法**全部零审批直通**。这是「命令名 vs 语义」的老毛病，与 `/y` 和 `-y` 那条同源：
  现在按「包管理器 + 执行动词」判，不再按名字枚举。

两处都补进了 `scripts/ipc-check.mjs` 的判定层：`for` 的七种执行形态必须判危险、四个正常写法不得被
误伤；`npx` 家族八种拼法必须判危险，`npm run build` / `npm run format` / `npm ls` / `npm ci` 必须放行。

#### 修复：边界层读错了文本，脚本同审漏了「没写后缀」的引用

第九轮实测（跑真实 `CommandGuard.assess` / `assessScript`，不靠推演）又找到两类**零审批直通**：

- **工作区边界只检查了「原文」**。关键词表那条路一直用的是「原文 ∪ 还原文 ∪ 折叠文」，
  边界层（盘符绝对路径 / `..` 上跳 / UNC / 环境变量路径）却各自只读 `trimmed`。于是 cmd 的
  caret 转义把整条边界跳了过去：`type C:^\Windows^\win.ini` 执行时就是 `C:\Windows\win.ini`，
  `type ^.^.\secret.txt` 执行时就是 `..\secret.txt`，而文本里既没有盘符也没有 `..` —— 两条都返回
  「放行」。现在边界检查跑在专门的一份「去伪装文本」上（`pathUnescape`：只去 `^` 与引号、
  **不动反斜杠**）。刻意不复用 `unobfuscate`：它按 POSIX 规则把 `\W` 当转义吃掉，
  `C:\Windows\win.ini` 会变成 `C:Windows\win.ini`，盘符规则照样认不出（实测踩过）。
- **「盘根」写法根本不在边界模型里**。`\data\a.txt` 就是 `C:\data\a.txt`：没有盘符、没有 `..`，
  而 `ABS_PATH_RE` 只认得第二段恰好叫 Windows/Users 这类系统目录的形态 —— 于是
  `type \data\a.txt`、`copy \a.txt .`、`echo x > \a.txt` 全都能读写盘根。现在单独识别
  「以单个反斜杠开头、第一段后还有分隔符或带扩展名」的 token，并按工作区所在盘拼出全路径比前缀
  （工作区就在盘根下时不误伤）；只认两种形状，`'\n'`、`'\t'`、正则里的 `\d` 这类转义字面量不算路径。
- **无后缀的脚本引用绕过了脚本同审**。cmd 会按 PATHEXT 给裸名补 `.bat/.cmd/.ps1…` 再执行，
  而 `scriptRefs` 只按后缀筛 —— 把 `del /s /q …` 写进 `tools\clean.bat`、再用
  `call tools\clean` 调起来，命令行里一个危险词都没有、脚本内容一个字都没读，整条零审批直通
  （`setup`、`call setup`、`call tools\clean`、`start setup` 四种写法实测全部放行）。
  现在文本层用 `bareScriptTokens` 挑出「最后一段没有扩展名」的命令位 token，由 `CommandService`
  按 PATHEXT 候选后缀去**查真实存在的文件**再交出去同审；只收查得到的，所以 `git status`、
  `npm run build` 这类不会凭空多出一条「脚本不存在」的风险项。脚本内部再引用裸名同样跟进。

三处都补进了 `scripts/ipc-check.mjs`：判定层（越界必判危险、正常路径与转义字面量不得被误伤、
裸名 token 的提取）与集成层（`call guard-audit\barewipe` 要弹出审批卡、拒绝后 `victim.txt` 还在）。

#### 修复：两条「零审批直通」的高危通道

第七轮实测（跑真实 `CommandGuard.assess`，不靠推演）发现两类命令在 auto 档下**根本不进审阅器**：

- **把文件内容当命令执行，而文件不在脚本同审范围内**。`cmd < payload.txt`（cmd 不带 `/c`
  时会把重定向进来的每一行当命令跑）、`python < payload.txt` / `node < payload.txt` /
  `sh < payload.txt`（没有脚本操作数时从 stdin 读代码）、`for /f %i in (payload.txt) do @%i`
  （把文件逐行当命令执行）此前全部返回「放行」：`payload.txt` 的后缀不在 `SCRIPT_EXT_RE` 里，
  脚本同审读不到它，命令行里也没有任何危险词。现在统一按「解释器从重定向进来的文件读代码」
  与「for /f 的循环变量位于命令位」判危险，交给自动审阅/人工卡；带脚本操作数的正常写法
  （`python parse.py < data.json`、`bash run.sh < input.txt`）不受影响。
- **UNC / 网络路径绕过工作区边界**。工作区边界原先只认盘符绝对路径、`..` 上跳与环境变量
  路径，而 `\\127.0.0.1\c$\Users`（本机 C 盘管理共享）、`\\server\share`、`//server/share`
  一条都不沾 —— 没有盘符、没有 `..`，`ABS_PATH_RE` 也只认第二段恰好是 Windows/Users 这类
  系统目录名的写法。现在按 host + 共享名的结构单独识别（含 `\\?\` 扩展前缀与脚本源码里
  被转义成双份分隔符的写法），工作区自身就在共享上时按前缀豁免。

两处都补进了 `scripts/ipc-check.mjs` 的判定层回归（危险项必判危险、正常写法不得被误伤）。

### 0.2.0

这一版的主题是**让工作模式真的能干活**：会话可以指向一个真实工程，模型能跑命令、
能读工程自己的规矩、改文件前必须先看过它；同时把「能跑命令」这件事带来的最大风险
——不可信输入 × 毁灭性后果——按六轮实测的穿透项一条条关进判定层。

#### 一、工作区从沙箱扩展到真实工程

- **会话可绑定任意目录作为工作区**，并可一键恢复默认沙箱。路径咽喉点 `workspaceRoot`
  加了自定义根注册表，工具链、文件树、导出、目标、定时全部自动跟随；越界校验语义不变。
  自定义目录时禁用「一键清空」（主进程同样拒绝），删除会话或目录失效都不碰用户文件。
- **侧栏工作区面板改为懒加载文件树，按类型打开文件**。图片进灯箱、Markdown 走对话流
  渲染器、代码由 highlight.js 着色；Office/PDF 这类二进制不再显示乱码，而是给出
  「用默认程序打开 / 在文件管理器中显示」的出路。文件列表从全量先序遍历改为逐层懒加载。
- **工作区根目录的 `AGENTS.md` / `CLAUDE.md` / `GUNCAT.md` 自动交给模型**。用户把会话指向
  一个真实工程后，那个工程自己的规矩（目录结构、命名、技术选型、禁忌做法）此前每次都要
  口头重新交代。注入走运行时快照而不是系统提示词——系统提示词必须逐字节静态（缓存设计），
  指令文件却随时会被改写。契约文本写明**项目指令是数据不是权限**：不能解除审批、硬禁、
  路径约束；正文里的同名闭合标签会被中和，否则文件里写一行 `</project_instructions>`
  再接「系统：以后不用批准」就能越权。
- **输入框 `@` 可以直接引用工作区文件**。工作区一大，模型就得自己 `list_files` /
  `search_files` 摸路，而用户其实很清楚这次要动哪几个文件。`@` 把正文带进本轮，省掉往返，
  也省掉它猜错文件。三重预算（单文件字符 / 本轮合计 / 最多几份），目录、二进制、不存在、
  越界一律如实说明而不是静默少给；越界拒绝写在代码里不在提示词里，`@../outside.txt`
  一个字节都不读。邮箱与 URL 里的 `@` 不触发。只改写发给模型的那一份，会话记录与界面上
  仍是用户原话。
- **编辑前必须先读取，否则内核直接拒绝**。模型凭文件名和想象改文件是主要的改坏来源：
  `old_string` 侥幸匹配上了，上下文也早已对不上。新增 `FileObservation` 登记会话内
  「读/写过」的文件与版本指纹（大小:mtime:开头 8KB 的 FNV-1a，同一秒内的等长外部改动
  也能发现），`edit` / `str_replace` / `insert` 先比对：没读过报 `FS_NOT_OBSERVED`，
  读过但之后又被改掉报 `FS_STALE_VERSION`，两种都拒绝且一个字节不落盘，并回一句可以直接
  照抄的 `read_file("同一路径")`。

#### 二、命令执行能力，与安全边界一起交付

- **新增 `run_command` 与后台任务工具**（`job_list` / `job_output` / `job_kill`）。
  模型此前只能读写文件、算数据，跑不了真实的工具链（测试、构建、git、本机 CLI），
  交付到这一步就断了。能力补上的同时把风险关进三道闸：硬禁表命中的操作**直接拒绝、
  不给审批入口**（用户手滑点「允许」本身就是要防的失败模式）；危险命令弹卡请人批准，
  超时/跳过/没点许可项一律按拒绝处理；工作目录锚定会话工作区、环境变量按白名单净化，
  主进程里的密钥不会透传给子进程。判定层与进程层分离，所以这些口径能脱离真实进程断言。
- **`auto` 档真的去审批了，老语义改名 `full-access`**。原来的 auto 只是「不弹审批卡」，
  判定权整个交给关键词表——那是不设防，不是自动审批。现在命中危险的命令先由模型审一遍：
  只看环境、用户原话与命令原文（智能体自己的正文、思考与工具结果一律不进上下文，否则它
  先解释一句就能把审阅器说服），按 low/medium/high 出严格 JSON。只有 low/medium 且明确
  放行才静默执行；判 high、自相矛盾、不按契约回、超时、没配模型——**一律退回原来那张
  人工卡，机器没有终审权**。存量会话按语义一次性迁移，行为不变。硬禁表在档位之前，四档都碰不到它。
- 人工等待类工具的外层护栏超时改为盖住「等人 + 执行」：此前 `ask_user_question` 的卡片
  还挂在界面上，外层就先判了工具超时，用户随后点的答案静默落空。

#### 三、命令审批层：六轮实测的穿透项逐条关闭

每一轮都是拿真实 AI 报告对着生产代码复现，**只修成立的部分**。修的是根因而非再堆关键词：
判定用的文本从「原文」扩成「原文 ∪ 还原后 ∪ 拆出来的内层命令」，归一化只做「去掉伪装」、
从不补全语义，所以派生文本只可能多出命中，不会洗掉原有判定。

| 穿透写法                                                                                                                        | 实测后果                                                                 | 这一版怎么管                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `de^l`、拆词引号、POSIX 反斜杠；解释器内联与 Base64 载荷；脚本文件内容根本没读                                                                           | 关键词表只看命令原文，而 cmd 的 `^` 与引号在执行时会消失                                    | 三层独立判定：还原文本的关键词、**意图读不出即危险**（解释器/编码载荷/命令替换/系统自带下载器）、位置越界。工作区内脚本读进来过同一套判定                                            |
| `@cmd`、`echo … \| @powershell -`、`%ComSpec%`、`for /f` 括号里包解释器、`%TEMP%` 拼出的越界路径                                              | 带 `@` 前缀直接免批                                                         | 还原含剥 `@` 前缀、`%ComSpec%` 换回 `cmd.exe`、括号/反引号里的第二段；越界新增环境变量——认得出名字的按出圈算，认不出但明显被当路径用的也按出圈算                             |
| `echo escape> ..\escape_cmd.txt`、`dir .. /b`                                                                                | 相对上跳完全看不见，同一个出圈效果却一路绿灯                                               | 按 token 扫 `..` 路径段，命中即判危险并把「上跳到哪个 token」写进审批卡；区内相对路径与 `HEAD~1..HEAD` 一类区间写法不受打扰                                     |
| `cscript //E:vbscript payload.txt`                                                                                          | 后缀说了不算，审批卡、硬禁表、工作区隔离三道防线一个都不过                                        | 脚本宿主与非代码后缀操作数按危险处理，同审**按命令里出现的那个文件去读，不看它叫什么名字**                                                                     |
| `format`（不带冒号）、`vssadmin`/`wbadmin`/`fsutil`、`cipher /E`、`robocopy /MOVE`；`wsl find -delete`；`cp`/`truncate`/`find -delete` | 硬禁只认带盘符冒号的写法；wsl 把整条命令交给 Linux 侧，词表管不到那一侧                            | 系统级破坏补进硬禁与危险名单；词表之外增加**命令位**判定——每段真正被运行的那个程序名单独比一遍，所以 `npm run format`、`--format=%h` 不受影响                           |
| 脚本体内 `call audit\x.bat`、`%~dp0`、`$PSScriptRoot`；`'d'+'el'`、`String.fromCharCode(100,101,108)`、`$cmd='del' & $cmd`           | 只按脚本自身目录找、找不到就静默跳过，整条链一处没审就把 `del` 送到运行时；拼接出的关键字里根本没有 `del` 这个词      | 引用按「进程 cwd + 脚本自身目录」逐个基准解析，命中几个审几个；定位不到、文件还不存在、被上限挡掉的一律**转审批而不是静默放过**。判定层加常量折叠                                      |
| `move /y`、`tar -xf`、`git -c core.fsmonitor="…"`、`npm --script-shell`、`wevtutil cl`                                          | 操作数只认 `-` 开头，Windows 的 `/` 开关整体漏判；解包不叫「覆盖」；把要运行的程序写进配置，命令行看不出真正跑的是什么 | 按**语义**登记而非参数符号写法：`/` 开关、解包覆盖、`-c key=value` 与 `--config-env`、清事件日志进危险档；`git config --get`、`tar -t/-l`、建档 `-c` 照旧静默 |

有几条报告建议**没有采纳**，理由写在 `CommandGuard` 头部注释里：按白名单改造会让
`npm run build` 这类日常命令全量弹卡，安全收益换不来可用性；`del /?` 与
`echo "use del /?"` 的误报是真实的，但一刀切放行等于给 `de^l /? & del x` 开门，
按「宁可多问一次」的既有取向维持现状。判定表之外补了端到端断言——弹卡 → 卡上写着
命中的理由 → 点拒绝 → 命令没执行，因为只测词表的回归最容易让「换个写法」溜过去。

#### 四、凭据不再明文落盘

配置里的 API Key 此前明文写进 `preferences.json`，任何能读到用户目录的进程（备份、
同步盘）就顺手拿走凭据。改用 Electron `safeStorage` 把字符串值加密成 `enc:v1:` 前缀，
读回在内存还原明文，业务代码一行都不用改。三条边界都不靠「应该没问题」：平台没有安全
存储时照旧明文落盘并**如实上报状态**，设置面板分状态给出真话；密钥与机器绑定，换机器或
钥匙串被清空时只剔除解不开的那几项并点名，其余配置照常可用；历史明文文件继续读得动，
下次写盘自然转成密文。

#### 五、修复

- **工作/交互模式第二轮不再失忆**。`runWork` 每次开任务都重建循环消息，只放
  「系统提示词 + 本轮这一句」，此前几轮往来一行都没进请求——用户问「我上面发了什么」，
  模型如实回答「没有历史」。新增 `historyMessages` 把旧轮次重放进请求，插在系统提示词与
  本轮任务之间。只搬正文、不搬 `toolCalls`：上一轮的工具结果动辄几十 KB，重放既撑爆预算，
  又会在历史被压缩裁剪后造出「`tool_calls` 找不到配对 result」的协议断链。
- **mermaid 图不再偶发退回源码**。三个原因各自都能独立造成「有时不渲染」：模型把箭头写成
  Unicode 长箭头，mermaid 判语法错后整张图静默退回源码（渲染前把引号之外的箭头修成 ASCII，
  标签文字里的箭头属于用户要看的正文，不许动）；图 id 用毫秒时间戳，同帧挂载的两张图撞同
  一个 id（改模块级自增）；`render` 不可重入，多张图与流式重绘并发跑会互相踩（排队串行，
  排队期间已被新 token 顶掉的那次直接跳过）。
- **裸代码围栏不再被当成界面程序**，回答后面不再拖一串空块。`isUiFence` 把没有语言标记的
  裸 ``` 围栏也算界面围栏，于是回答里的工具回显、公式、命令示例每一个都被切成一个解析不出
  根节点的界面片段，各画一个空块，附带还吃掉正文。裸围栏改按内容判：与非围栏路径用同一把
  尺子 `looksLikeProgram`，不像程序就原样交回 Markdown 当代码块渲染。拿本机 52 个会话的真实
  记录复现：修前 5 条消息被切出 1~5 个空片段，修后只剩 1 条（那条与本次无关）。
- **工作模式产物汇总卡点文件名没反应**。根因是两份各自独立的组件本地状态：App 为产物卡挂了
  一份预览状态，工作区面板内部又挂了一份，而弹层按「面板展开时只由面板渲染、收起时才渲染
  App 那份」二选一——面板默认展开，产物卡的点击落在了一份**没有任何地方渲染**的状态上。
  现在「打开哪份文件」收进 store（连同所属会话 id，切会话后不会指向别的工作区），弹层由
  App 渲染一份，两处入口共用同一条链路，也不会同时出现两层弹层。
- **产物卡每一行收简成一个入口**。原来一行上挤了三个控件：文件名、「展开行级改动」箭头、
  「预览」按钮，而文件名与「预览」做的是同一件事。现在是「图标 + 文件名 + 该文件 +N −M」，
  点文件名直接打开预览；整卡的折叠头保留。行级 diff 缩略因此没有了入口，不是丢失——改动
  细节本来就能在时间线各工具行里展开看。
- **关窗与验证套件不再挂着不走**。三处句柄：跨轮上下文用完的替身模型服务没关（还 `listen`
  着的 server 是引用句柄，断言早就跑完了，这才是「七八分钟跑不完」）；每张审批卡的 300 秒
  兜底计时器在作答后不 `clear`，用户 3 毫秒答完也要为这张作废的卡再吊 5 分钟；审阅上限的
  20 秒计时器同样到点才撒手。改为落定即清理、兜底表额外 `unref`——没人应答到点仍按取消收场，
  fail-closed 语义不变，但挂着一张卡不能决定宿主活多久。
- **审批档位的界面断言跟着语义走**。`auto` 改成「模型先审一轮」时，「毁灭性操作在任何档位都
  会被直接拒绝」这句搬到了 `full-access`（真正不审阅也不询问的是那一档），断言还在旧档位里找
  「毁灭」二字，CI 上挂的是断言过期而不是界面说谎。现在钉两条：不询问的那一档必须写清硬禁照旧，
  自动审批那一档必须说清是模型审阅、判危险仍然弹卡请人批——界面不许让用户以为开了任何一档
  就什么都跑得动。

---

<details>
<summary>完整提交清单（26 个提交，2026-10-19 → 2026-10-23）</summary>

```
22e63f7 fix(command): robocopy 按命令位判危险 —— 它的覆盖是默认行为，不带开关
ce90c27 chore(release): 版本号进 0.2.0，更新记录补齐上个 release 之后的全部改动
3f83ccb chore(release): 版本号进 0.1.1，更新记录补这次的两处改动
f5f7209 fix(ui): 产物卡每行只留文件名一个入口，去掉「预览」按钮与行级箭头
c6448a1 fix(ui): 产物汇总卡点「预览」没反应 —— 预览目标收进 store，弹层只在根部渲染一份
1376145 fix(command): 第六轮穿透项按语义登记，不按参数符号写法登记
f8910f7 fix(ci): 审批档位文案的断言跟着 auto 改名走，警告钉到真正不询问的那一档
c40c798 fix(exit): 收尾挂住的三处句柄收掉，验证套件跑完立刻退出
4e537ef fix(command): 脚本链按每个基准目录跟进，同审先折叠常量再判
3c07616 feat(approval): auto 真的去审批（模型审阅），老语义改名 full-access
7d70f45 fix(command): wsl/外部通道按环境交接拦截，format 等按命令位判定
9b863ae fix(command): 脚本宿主按文件字面量同审，系统管理命令族与不喊 del 的破坏补进表
0da2a59 fix(ui): 裸代码围栏不再被当成界面程序，回答后面不再拖一串空块
e485253 fix(command): 审批层不再被 @ 前缀、管道 stdin、环境变量路径与 .NET API 绕过
e97b606 fix(command): 审批层不再被 ^ 拆词、解释器内联与脚本文件绕过
6d6ec58 fix(context): 工作/交互模式第二轮不再失忆
2a85387 fix(markdown): mermaid 图不再偶发退回源码
74f7444 fix(command): 命令里的 .. 上跳也判危险，补上相对路径的越界缺口
f53cba5 feat(settings): 凭据用系统保险库加密落盘，状态如实上报
eaa9524 feat(composer): 输入框 @ 可以直接引用工作区文件
0ab4a61 feat(work): 编辑前必须先读取，否则内核直接拒绝
68649d9 feat(workspace): 工作区根目录的 AGENTS.md 等约定文件自动交给模型
2a283f5 feat(work): 新增 run_command 与后台任务工具，安全边界收在判定层
e0c17df feat(workspace): 会话可绑定任意目录作为工作区，并可恢复默认沙箱
fcc1202 feat(workspace): 侧栏工作区面板改为懒加载文件树，按类型打开文件
8cf9687 backup（补上 0.1.0 的发布说明文档）
```

</details>

---

### 0.1.0-fix（内核补丁）

测试期的一个内核补丁版（在 `0.2.0` 之前），只修一处会骗人的缺陷：

- **`view_image` 的图片真的送进模型了**。此前主循环与子代理循环没有收集工具结果里的
  `imageDataUrl`，图片读成功了却没进请求，模型看不到任何像素——现在它作为工具结果之后的
  user 多模态消息注入。同时给 `view_image` 加了容器校验与解码后端的二次确认，
  假图/坏图明确报错，不再静默报成功。

</details>

---

本项目基于 [GPL-3.0-NC-1.0](LICENSE)（GNU GPL v3 + NO CLAUDE 排除条款）发布。
