# 项目约定

本文件记录人类维护者对 Agent 的长期约定，每轮随运行时快照注入，按此工作。

## 构建与打包（Android 为主）

- **每次任务完成后，必须重新打包 APK**：执行 `npm run dist:android`。
  - 该脚本（`scripts/build-android.mjs`）会先跑 `vite build --config vite.mobile.config.ts` 重新构建 `src/mobile` 的前端产物到 `android/app/src/main/assets/public`，再复制 `resources/`，随后用 SDK 自带工具链（aapt2 → javac → d8 → zipalign → apksigner）出包。
  - 产物：`release/Guncat-Work-<version>-android.apk`。**不要**只跑 Vite 或只改 assets 就宣称完成。
  - 需要 JDK 17+ 与 Android SDK（platform 35 + build-tools 35.0.0）；SDK 放在项目内 `.android-sdk/` 或设置 `ANDROID_HOME`。
- 桌面版（Electron）仍保留原打包链路：`npm run dist:setup` 产出 `release/Guncat-Work-<version>-setup.exe`。Android 任务不要求跑它，除非改动同时影响桌面端。
- 打包完成后向用户报告产物路径、版本号与体积；打包失败时如实报告失败步骤与原始输出，不要谎报成功。

## 代码与提交

- 使用 git 管理项目。完成任务后提交，提交信息用 `type(scope): 中文摘要` 的形式（如 `fix(command): ...`）。
- 面向用户阅读的交付物用 .docx/.xlsx/.pptx；代码与配置保持源格式。
- `.smoke/`、`.tmp/`、`out/`、`android/keystore/*.jks`、`.android-sdk/` 等属本地产物，已在 gitignore 内，不要提交。

## 平台边界

- `src/core/` 是与桌面/鸿蒙共享的业务内核，**禁止**在这里写 WebView/Android 专属代码；平台差异放在 `src/mobile/`（浏览器适配层、宿主、原生桥）。
- `run_command` 在 Android 上是**真实进程**：随包内置 Termux 用户态（`android/.../TermuxBootstrap.java` 首次解压，`ShellManager.java` 跑 `abcd/bin/bash`），JS 侧在 `src/mobile/platform/shellExec.ts` 与 `mirror.ts`；系统 `/system/bin/sh` 是兜底。
  `targetSdk` 必须是 28（Android 10+ 禁止 targetSdk ≥ 29 执行应用私有目录文件），内置 bootstrap 的路径按等长规则改写（见 `scripts/prepare-termux-bootstrap.py`）。`src/mobile/platform/shell.ts` 只是浏览器预览的回退实现，**不要**把它当成真机能力描述。改执行层、bootstrap 或镜像边界时同步更新 README、`docs/ANDROID.md`、`docs/THIRD-PARTY.md` 与 `android-check.mjs` 的断言。
  **改内置 bootstrap 内容必须同步提升 `android/app/src/main/java/com/guncat/work/TermuxBootstrap.java` 的 `VERSION`**：设备只在 `.guncat-bootstrap` 标记与 `VERSION` 不一致时才删除并重新解压 `abcd`；只重打 APK / 重新生成 bootstrap zip 不会让已安装旧版的设备拿到新内容。新增 Python 包（如 `guncat_office`）、更新工具链或库之后都要提升；`scripts/add-python-preset.py --verify` 只校验 APK 资产里的 zip，不能替代版本提升。提升后升级安装会整目录重建一次（`abcde` 用户目录保留，手动 `pip install` 的包会丢）。
- 桌面构建与 Android 构建共用渲染层组件；新增界面必须同时检查 `mobile.css` 的窄屏表现。

## 危险命令审批（CommandGuard）

- 判定层在 `src/core/service/CommandGuard.ts`，审批链路在 `src/core/service/CommandService.ts`。
- 改动判定规则后，必须同步在 `scripts/ipc-check.mjs` 补回归用例（判定层 + 集成层各一组），并确保「正常命令不被误伤」。
- 交付前跑 `npm run typecheck` 与 `node --check scripts/ipc-check.mjs`。


## 跨端同步（以鸿蒙版为上游，面向后续「把版本同步到 x.y.z」）

本仓库主要服务 Android 端（同时保留 Electron 桌面构建）。维护者以后只需说「把版本同步到 x.y.z」，默认按本节执行。

### 1. 先定位差异
- 上游参考仓库：同级目录 `../Guncat-Work-for-hmos`（只读参考，不改它）。
- `git -C ../Guncat-Work-for-hmos log --oneline --decorate -40`、`git tag --sort=-creatordate` 找到目标版本对应的提交/tag；以上次同步版本（如 `v7.3.0`）..HEAD 为范围。
- 读上游 `CHANGELOG.md` 新版本一节；用 `git diff --stat v<上次>..HEAD -- entry/src/main/ets entry/src/main/resources/rawfile tooling ...` 列清单，再对照本仓库 `CHANGELOG.md`/`src` 判断哪些已实现、哪些是鸿蒙专属、哪些要移植。

### 2. 取舍规则（功能对齐，不是代码对齐）
- **要同步**：功能与交互行为（设置入口、开关、页面、工具、提示词规则、数据格式、产品行为，如更新日志、AI 生成标识、文件管理、个性化指令逐条开关、工作模式产物选择、去掉强制自检报告和 mermaid、交互模式一句话总结、会话空草稿回收、模型配置指引等）；请求/内核逻辑（Files API 图片引用、摘要超限重试、压缩保留用户原话、项目指令自动载入、只读命令并发、技能 v2、产物汇总规则等）；提示词与技能资产的内容（但把鸿蒙工具名/平台描述改成 Android 真实能力）。
- **不同步**：鸿蒙外观/视觉重做（卡片白底描边阴影、选项卡外框、侧栏胶囊/玻璃选中态、品牌蓝列表行、系统 SymbolGlyph 图标与去圆底、字号/圆角/间距、输入区悬浮改造等）；鸿蒙平台专属（targetSdk/API、ArkUI/ArkTS 实现、CoreSpeechKit、原生 CPython 异步/调度/内存回收等性能优化、hvigor 构建）；上游仓库治理（CI、GitHub Actions、Agents.md/协作规则、CodeQL/AI review、pre-commit、贡献者名单、发布 tag 校验等），本仓库保持简单，不引入。hmos 的「玩转应用」等鸿蒙应用内资产也不搬。
- 有疑问时以**用户在 Android 上能不能用到同一功能**为准；只是「看起来像鸿蒙版」的改动一律不做。

### 2.1 更新日志 / 发布说明：统一复用鸿蒙版，不要自己写
- 上游 `Guncat-Work-for-hmos` 的 `docs/releases/` 与 `rawfile/releases/` 是三端共用的更新日志；Android 应用内「更新日志」整批复用上游 `rawfile/releases/*.md` 与 `src/core/common/ReleaseNotes.ts`（保持文件、标题与固定顺序，只做 LF 换行统一），**不要按当前端是否已发过滤**（如 `v8.0.0-preview` 也要原样包含）。
- **区分两个东西**：`resources/releases/`（应用内「更新日志」）三端共用，整批复用上游，**不要自己撰写、生成、改写或编造**，也不要从 `CHANGELOG.md` 拆节生成；`CHANGELOG.md` 是本仓库 Android 自己的更新记录，**必须保留并维护本版条目（如 `## 8.0.0`：Android 实际同步的功能、修复、验证与未同步项），不要把它删回同步前，也不要用它覆盖上游 release**。正式版 release 说明由维护者统一三端后在上游补充，同步时原样带过来；版本号按要求同步到 `x.y.z` 即可，不用操心 GitHub tag。

### 3. 文件映射速查
| 上游（ArkTS/ets） | 本仓库（Android/TS） |
| --- | --- |
| `entry/src/main/ets/common/*` 纯逻辑 | `src/core/common/*`（无 `@kit.*` 依赖的可直接复制并转 LF） |
| `entry/src/main/ets/model/*` | `src/core/model/*` |
| `entry/src/main/ets/export/*.ets` | `src/core/export/*.ts`（按功能点改，注意 Android 已有 TS 生成器） |
| `service/AgentLoopService.ts`、`ChatService.ts`、`common/PromptBuilder.ts` | 同名 `src/core/...` |
| `service/WorkFileService.ts`、`WorkToolRunner.ets`、`WorkSkillService.ts` | `src/core/service/...`（Android 已做平台适配，**不可整文件覆盖**，用 `git diff v<旧>..HEAD` 逐段移植） |
| `viewmodel/ChatViewModel.ets` | `src/main/session/SessionManager.ts`（工具调度、压缩、快照、会话状态）+ `src/renderer/src/store.ts` + `src/mobile/host/index.ts` / `src/main/ipc.ts` |
| `pages/views/components/*.ets`（ArkUI） | `src/renderer/src/components/*.tsx`、`src/renderer/src/guncat-ui/*`、`src/renderer/src/styles.css`；窄屏另查 `src/mobile/mobile.css` |
| `views/GuncatUi*.ets`、`common/GuncatUi*.ts` | `src/renderer/src/guncat-ui/*` + `src/core/common/GuncatUi*.ts`（`GuncatUiPaint.ts` 是共享几何纯逻辑） |
| `rawfile/{skills,releases,guides,licenses,interactive-tier-*.md}` | `resources/{skills,releases,guides,licenses,interactive-tier-*.md}`（`releases` 与 `ReleaseNotes.ts` **整批复用上游**，见 2.1） |
| `tooling/python/local-pkgs/<pkg>` | `resources/python/<pkg>`（如 `guncat_office`），由 `scripts/add-python-preset.py` 注入内置 Python |
| `service/PythonService.ts` 等原生运行库 | 不移植；Android 用内置 Termux Python 子进程，纯 Python 包写入 bootstrap |
| `entryability`、`module.json5`、`build-profile.json5` | `android/` 对应部分；通常只改版本号 |

### 4. 落地步骤与坑
1. 先复制**纯逻辑新模块**（common/model 无平台依赖的）并转 LF；把新增常量补进 `Constants.ts`。旧文件用脚本改（本机 `ops_edit_file` 会因 NTFS 元数据报 METADATA_UNSUPPORTED，先写 python 脚本到 `.tmp/` 再执行）。
2. **不整文件覆盖已适配的核心服务**：`WorkFileService`、`SessionManager`、`PromptBuilder`、`AgentLoopService`、`ChatService`、`GuncatUi*` 渲染层等，保留 Android 已有补丁（`run_command` 审批、工作区镜像、Android POSIX 路径、Electron/WebView 分叉、旧会话兼容等）。
3. **资源整批同步**：技能库可直接「删除旧 `resources/skills` → 复制上游 `rawfile/skills`」；检查技能脚本依赖的纯 Python 包已列入 `scripts/python-preset-packages.txt` 或 `resources/python`，然后 `python scripts/add-python-preset.py --verify`（需要时重跑脚本更新 `android/.../bootstrap-aarch64.zip`；该 zip 约 200MB+，不入库）。**只要 bootstrap zip 内容变了（新增/更新 Python 包、`resources/python`、工具链或库），就必须同时提升 `TermuxBootstrap.VERSION`**，否则已安装旧版的设备会跳过解压、只看到旧内容（8.0.0 实机曾因只加了 `guncat_office` 没升 `VERSION` 而报 `ModuleNotFoundError: No module named guncat_office`）。移动端 `src/mobile/resources.ts` 要把技能文本与二进制资源（png/docx 等）都装进 memfs `/guncat/resources`；桌面端 `ResourceManager` 直接读 `resources/`。
4. **Android 没有 `run_python`/`shell` 工具**：只有 `run_command`（真实 bash/内置 python3）。上游技能正文与提示词里的 `run_python`/`shell` 不要新增伪工具；在 `load_skill` 时统一加映射说明（`run_command(python3 .skills/<id>/scripts/xxx.py ...)`）或改写为 Android 工具名。`run_js`/`transform_file` 保留为旧版兼容。
5. **界面**：新增页面沿用 Android 设置/全屏页/窄屏规范；样式放各自 CSS/模块，避免多人同时改 `styles.css`。跨端共享 React 组件只通过 `window.guncat` 契约访问宿主；新增 IPC/桥接要同时实现 `src/main/ipc.ts`+`src/preload/index.ts` 与 `src/mobile/host/index.ts`，并更新 `src/ipc/contract.ts`、`src/renderer/src/env.d.ts`。
6. **Android 本地补丁要防上游覆盖**：`resources/python/guncat_office` 是上游 `tooling/python/local-pkgs/guncat_office` 的副本，但本仓库已针对 Android 真机打了两处本地修复——(a) `core.py` 字体解析回退（只有常规 CJK 字体时粗体/拉丁族不再落空，`pil_font` 走 `guncat_fonts.path()`，缓存键含 family/bold）；(b) `ppt.py` QA 的 `font_unresolved` 警告；另 `scripts/python-preset/guncat_fonts.py` 的系统字体候选包含 `HarmonyOS_Sans_SC.ttf`。整批同步上游该目录后要检查补丁是否还在，不在就回补（详见 `docs/ANDROID.md` 4.6）；长期应推动上游合入。
7. **AI 生成标识**：开关默认关闭；显式（界面角标/复制/导出）与隐式（OOXML `docProps/custom.xml`、SVG `metadata#aigc-mark`、PNG tEXt）都只在打开时写入；Python 侧读 `GUNCAT_AIGC_MARK`（两套 `shellExec.buildCleanEnv` 从 `AigcMark.isEnabled()` 注入；桌面另设 `PYTHONPATH=<resources>/python` 以 import `guncat_office`）；主进程 `SessionManager` 同步 `AigcMark.setEnabled`，渲染层 `aigcState` 独立同步；包名统一 `com.guncat.work`。
8. **验证**：`npm run typecheck`；`npm run smoke`（或分项）；`node scripts/android-check.mjs`（视环境）；最后**必须重新打包 APK**：`npm run dist:android` → `release/Guncat-Work-<version>-android.apk`，报告路径/版本/体积；失败如实报告步骤与输出。

### 5. 版本同步清单（以后每版照着勾）
- [ ] `package.json` 的 `version` 与 `package-lock.json` 根版本
- [ ] `src/core/common/Constants.ts` 的 `Constants.APP_VERSION`
- [ ] `android/app/src/main/AndroidManifest.xml` 的 `android:versionName`（`versionCode` 由构建脚本按分钟生成、只增不减，不手改）
- [ ] `README.md` / `README_EN.md` 徽章、安装包文件名、能力表/工具数/技能数；`installer/README.md` 等处版本引用
- [ ] 应用内更新日志整批复用上游：删除旧 `resources/releases/` → 复制上游 `rawfile/releases/*.md`；`src/core/common/ReleaseNotes.ts` 复制上游固定顺序索引（三端共用，含预览版；勿自写、勿按已发端过滤、勿改顺序）；不要从 `CHANGELOG.md` 生成 release
- [ ] `CHANGELOG.md` 保留并更新 Android 本版条目（如 `## 8.0.0`：功能/修复/验证/未同步项），不要删回同步前，不要拿它替代上游 release
- [ ] `docs/ANDROID.md`（Python 包/技能/资源/版本说明）、`docs/PORTING.md` 如涉及；`AGENTS.md` 补充本版取舍
- [ ] `npm run typecheck`、`npm run smoke`、`npm run dist:android`；核对 APK 版本号/体积后提交（`type(scope): 中文摘要`）

### 6. 8.0.0 已做取舍（后续判断可复用）
- 已同步：设置内更新日志、AI生成标识开关（默认关）与合规许可页、模型配置指引页、个性化指令逐条开关、图片 Files API 与 `view_image` URL 直传、聊天历史图片迁移、工作模式 `select_artifacts` 与去 mermaid/自检报告、交互模式一句话总结与图表/卡片布局功能修补及提示词、能力调度八档丰富度、文件管理入口与页面（筛选/排序/浏览/预览/导出分享/重命名删除上传新建文件夹）、同一模式只保留一条空草稿、只读 shell 并发、摘要超限重试与压缩保留用户原话、项目指令自动载入、技能体系重构为可执行 Agent Skills v2（技能库 + 提取资源 + 随包 Python `guncat_office` Office Studio 引擎）。
- 更新日志/记录：应用内「更新日志」**整批复用鸿蒙版三端 release**（`v8.0.0-preview`、`v7.3.0`、`v7.2.0`、`v7.1.0`、`v7.0.0-alpha`、`v7.0.0`、`v6.3.0`、`v6.2.0` 共 8 篇，顺序同上游），`ReleaseNotes.ts` 同上游；`CHANGELOG.md` 保留 Android 8.0.0 条目（功能、bootstrap/预览字体修复、验证与未同步说明），不用于生成 release。实机修复：`TermuxBootstrap.VERSION` 提升到 r2 以重建 bootstrap 补齐 `guncat_office`；`guncat_office` 字体回退为 Android 本地补丁（见 4.6）。
- 未同步（有意）：侧栏新建/表格提取改列表行与玻璃选中样式、交互模式卡片白底描边阴影、选项卡统一外框、系统矢量图标去圆底、输入区/字号等纯视觉改版；HarmonyOS targetSdk 26、原生 CPython 异步/调度/内存回收等性能与平台项；上游 CI/工作流/Agents/贡献者/CodeQL/release tag 等仓库治理。
