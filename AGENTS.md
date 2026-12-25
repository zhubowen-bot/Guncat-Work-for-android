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

## 跨端同步（以鸿蒙版为上游；维护者说「把版本同步到 x.y.z」时按此执行）

- 上游：同级目录 `../Guncat-Work-for-hmos`（只读，不改它）。用 `git tag --sort=-creatordate` / `git log` 找目标版本，以上次同步 tag..HEAD 为范围；读上游 `CHANGELOG.md` 新版本与 `git diff --stat` 清单，对照本仓库判断哪些已实现、哪些要移植。
- **功能对齐，不是代码对齐**：同步功能、交互行为、提示词、技能资产与内核逻辑（鸿蒙工具名/平台描述改成 Android 真实能力）；不同步鸿蒙纯视觉重做（卡片样式、侧栏选中、系统图标、输入区外观等）、鸿蒙平台与性能项（targetSdk/ArkUI/原生 CPython 调度等）、上游仓库治理（CI/Actions/Agents/CodeQL/贡献者/tag 校验等）。判断标准：用户在 Android 上能否用到同一功能。
- **更新日志 / CHANGELOG 边界**：应用内「更新日志」`resources/releases/` 与 `src/core/common/ReleaseNotes.ts` 整批复用上游（三端共用，含上游当时的预览版，原样、原顺序，只统一 LF 换行），**不要自己撰写或从 CHANGELOG 拆节生成**；`CHANGELOG.md` 是本仓库 Android 自己的更新记录，**保留并更新本版条目**，不要删回同步前，也不要用它替代上游 release。版本号按要求同步，不操心 GitHub tag。
- **文件映射**：
  - `common/*`、`model/*`（无平台依赖的纯逻辑）→ `src/core/common|model/`；`export/*.ets` → `src/core/export/*.ts`。
  - `AgentLoopService / ChatService / PromptBuilder / WorkSkillService` → 同名 `src/core/`。
  - `WorkFileService / WorkToolRunner` 与 `GuncatUi*` 渲染层：Android 已做适配，**不要整文件覆盖**，按上游 `git diff` 逐段移植并保留 Android 补丁。
  - `viewmodel/ChatViewModel` → `src/main/session/SessionManager.ts` + `src/renderer/src/store.ts` + `src/main/ipc.ts` / `src/mobile/host/index.ts`。
  - ArkUI `pages/views/components` → `src/renderer/src/components/`、`guncat-ui/`、`styles.css`；窄屏看 `src/mobile/mobile.css`。
  - `rawfile/{skills,releases,guides,licenses,interactive-tier-*.md}` → `resources/`；`tooling/python/local-pkgs/<pkg>` → `resources/python/<pkg>`；`PythonService` 等原生运行库不移植（Android 用内置 Termux Python）。
- **落地要点**：
  1. 先复制纯逻辑新模块并转 LF，新增常量补进 `Constants.ts`。
  2. 资源整批同步：技能库「删除旧 `resources/skills` → 复制上游 `rawfile/skills`」；检查脚本依赖的纯 Python 包并重跑 `python scripts/add-python-preset.py` + `--verify`。**bootstrap 内容有变（增删/更新 Python 包、工具链、库）必须同时提升 `TermuxBootstrap.VERSION`**，否则旧安装凭标记跳过解压、只看到旧内容（`--verify` 通过不能替代）；升级重建 `abcd` 时 `abcde` 保留、手动 `pip install` 会丢。移动端 `src/mobile/resources.ts` 还需把技能文本/二进制资源装入 memfs `/guncat/resources`。
  3. Android 没有 `run_python`/`shell`，真实通道是 `run_command`（内置 bash + python3）：上游技能的这两处工具名不要新增伪工具，在 `load_skill` 统一附映射说明或改写；`run_js/transform_file` 仅保留兼容。
  4. 新界面沿用 Android 设置/全屏页/窄屏规范，样式放独立 CSS；跨端共享 React 组件只经 `window.guncat`，新增接口要同时实现 `main/ipc.ts`+`preload` 与 `mobile/host/index.ts`，并更新 `contract.ts`、`env.d.ts`。
  5. `resources/python/guncat_office` 是上游副本，但 Android 本地有字体回退/QA 字体守卫补丁（见 `docs/ANDROID.md` 4.6）；整批同步该目录后若上游尚未合入，需保留/回补，长期推动上游。
- **版本清单**：`package.json` + `package-lock.json`、`Constants.APP_VERSION`、`AndroidManifest.xml` 的 `versionName`（`versionCode` 由构建脚本生成、不手改）、README/README_EN 徽章与安装包名、`installer/README.md`；`CHANGELOG.md` 保留并更新本版；`resources/releases` 与 `ReleaseNotes.ts` 复制上游；`docs/ANDROID.md` 如涉及；`npm run typecheck`、`npm run smoke`（或分项）、`node scripts/android-check.mjs`、`npm run dist:android` 出 `release/Guncat-Work-<version>-android.apk` 后提交。

汇报与道歉规范
-------

* 汇报不要惜字如金。完成工作后要讲清楚：改了什么、为什么改、涉及哪些页面或文件、验证结果、还有什么边界或未做项。

* 做错事后道歉不能寥寥数语。要具体承认错在哪里、造成了什么影响、如何补救、当前状态；不要用空泛的一两个字敷衍。

* 发现理解可能有偏差、材料有缺陷、环境或权限有问题等等可能需要用户确认的问题时，先向用户说清楚自己的理解并向用户确认，不要急于动手删改，也不要自己雷霆大思考来猜测用户是怎么想的，直接问用户就好，不要猜测、赌注用户的意图。

过程汇报与决策边界（用户明确要求，长期有效）
----------------------

* **不许闷头干活到结束才汇报。** 开始动手前说明我准备改什么、不改什么；完成定位或第一批修改后先汇报一次；发现新问题或需要扩大范围时先停下说明并征求同意。用户催快时可以减少低价值的检查与赘述，但不能省掉关键进度、偏差与结果汇报。

* **不要自作主张。** 用户指出 A 问题，就只修 A；不要不经过用户同意就顺手改 B、删除 C、重做 D，你认为必要的，可以向用户汇报并征求用户同意后实施，不能因为我让你不能自作主张，你就躺平，不分享你的意见和看法，也不能不经过用户同意就私自干活。不是限制你做事，而是要求你多和用户沟通，你可以顺手改 B、删除C、重做D，但是需要用户同意。对于审美、文案层级、功能取舍这类没有唯一技术答案的事，不替用户拍板，先说明理解并确认。

* **汇报要具体且诚实。** 不要只报喜、不要用堆砌术语掩盖判断失误；已经验证和尚未验证的要分清。犯错时明确道歉，不辩解、不轻描淡写，不把用户的批评当成压力来源。

* **尊重用户既有规范。** 新改动不得带回用户以前明确删除过的东西；不确定历史时先问，不要从旧页面或旧代码里原样照搬。
