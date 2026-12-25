// LegalDocuments: 设置 →「合规与许可」页面的内容。
//
// 只放两类内容：
// 1. AI 生成内容标识说明（当前版本的显式/隐式标识实现）；
// 2. 第三方组件与许可（随包组件、许可证和原文）。
//
// 不写隐私政策、用户协议、未成年人条款等需要法务确认的文本。
// 本文件按 Android 版实际随包组件整理（内置 Termux 用户态、Python 3.14、Office Studio、
// PDF.js 与前端依赖）；许可证原文位于 resources/licenses/，由「开源许可证全文」逐份读取。
export class LegalDoc {
  id: string = '';
  title: string = '';
  summary: string = '';
  body: string = '';

  constructor(id: string, title: string, summary: string, body: string) {
    this.id = id;
    this.title = title;
    this.summary = summary;
    this.body = body;
  }
}

export class LegalLicense {
  label: string = '';
  file: string = '';
  license: string = '';

  constructor(label: string, file: string, license: string) {
    this.label = label;
    this.file = file;
    this.license = license;
  }
}

export class LegalDocuments {
  static readonly UPDATED: string = '2026-12-25';
  // 完整第三方声明的随包文件（相对 resources/）
  static readonly NOTICE_FILE: string = 'licenses/THIRD_PARTY_NOTICES.md';

  static readonly AIGC: LegalDoc = new LegalDoc(
    'aigc',
    'AI 生成内容标识',
    '「AI生成标识」开关默认关闭；打开后，应用内、复制文本和导出文件才带显式标识，文件元数据里才写入隐式标识。',
    `## 1. 服务形态

本应用不内置、不代理、不转售任何大模型服务，也不包含开发者持有的模型 API Key。模型服务由你在设置中自行配置：你填写服务商 Base URL、API Key 和模型名，请求由设备直接发送到该服务商。

应用可能提供常见服务商的 Base URL 预设或占位提示，但不含可用 Key。生成合成内容的模型服务由你自行选择，开发者不提供该模型服务。

## 2. AI生成标识开关

设置 →「系统」→「AI生成标识」子页内的开关是显式与隐式标识的总开关，**默认关闭**，新安装与版本更新后都保持关闭；只有你手动打开后，应用才在界面、复制文本、生成与导出的内容中添加以下标识。

- 关闭时：不显示 AI生成 角标；复制文本不追加标记；分享与导出不生成带标识的副本；工作区压缩包不附说明文件；生成的 Word / PowerPoint / Excel / SVG / PNG 预览以及 Office Studio 产物均不写入任何可见标识、文档属性字样或隐式元数据。
- 打开时：按下列方式添加显式标识与隐式标识；Python 生成脚本与旧版导出工具统一遵循该开关。
- 开关只影响之后新生成、复制或导出的内容，不追溯修改已有文件；关闭开关后，已完成标识的旧文件保持原样。

## 3. 显式标识（开关打开时）

| 场景 | 标识位置 | 形式 |
| --- | --- | --- |
| 对话回答 | 回答正文末尾 | AI生成 小角标 |
| 工作模式最终回答 | 最终回答正文末尾 | AI生成 小角标 |
| 交互模式消息 | 消息末尾 | AI生成 小角标 |
| 复制纯文本 | 文本末尾 | 追加 AI生成 |
| 复制 Markdown | 文本末尾 | 追加 > AI生成 |
| 导出 Word | 正文末尾 + 每页页脚 | 8pt 浅灰 AI生成 |
| 生成 PowerPoint | 每页左下角 | 8pt 浅灰 AI生成 |
| 生成 Excel | 打印/页面布局页脚 | AI生成 |
| 生成 SVG | 图片右下角 | AI生成，字号不低于最短边 5% |
| SVG 预览 PNG | 图片右下角 + PNG 元数据 | AI生成 文字 + AIGC 字段 |
| 工作区 ZIP | 压缩包根目录 | _AI生成内容标识.txt |

## 4. 隐式标识（开关打开时）

- Word / PowerPoint / Excel：在 docProps/custom.xml 写入名为 AIGC 的自定义属性，值为附录 E 规定的 JSON，每个文件仅一份。
- SVG：在根元素后写入 metadata id="aigc-mark"，内容为同一份 AIGC JSON。
- PNG 预览：在 tEXt 块写入 AIGC 关键字和 JSON。

字段包括生成合成标签、生成合成服务提供者名称/编码、内容制作编号、内容传播服务提供者与传播编号。首次写入时传播者与制作者一致。

## 5. 不涉及的场景

本应用不提供合成人声/仿声、人脸生成/替换/操控、姿态操控、沉浸式拟真场景等深度合成能力，不生成或导出音频、视频文件。

朗读功能使用 Android 系统 TTS 播放 AI 文本，不提供音色克隆/仿声，也不产生可下载的音频文件；开关打开时朗读控制条显示 AI生成 提示，关闭时不显示。

## 6. 导出与分享

开关打开时，复制、导出 Word、生成 PPT/Excel/SVG、分享工作区文件、导出工作区 ZIP 都会按上述方式添加标识；关闭时上述操作均不添加显式或隐式标识。CSV/JSON 等结构化数据为保持可机读性，不在数据行中插入会破坏结构的标识；开关打开时其 AI 生成属性在应用内角标、产物卡片和 ZIP 说明文件中体现，关闭时均不出现。`
  );

  static readonly THIRD_PARTY: LegalDoc = new LegalDoc(
    'thirdparty',
    '第三方组件与许可',
    'Android 版随包的内置 Linux 用户态、Python 运行时、Office Studio 组件、界面库及其许可证。',
    `## 1. 内置 Linux 用户态（Termux bootstrap）

Android 版的 run_command 使用随包的 Termux 用户态（arm64），其中包含 bash、coreutils、grep/sed/awk、tar、git、Node.js + npm、Python 3.14、ffmpeg、jq、curl、OpenSSH、rsync 等常用工具。主要组件与许可如下：

| 组件 | 许可证 | 用途 |
| --- | --- | --- |
| Termux bootstrap | GPL-3.0 | 内置 Linux 用户态与包管理（各子包另带自己的许可，解压后位于 share/LICENSES 与 share/doc） |
| mksh | MirOS licence | sh / mksh |
| toybox | 0BSD | ls/cat/grep/sed/awk/find/xargs 等 |
| libarchive | BSD-2-Clause | tar / unzip / cpio / zip |
| git | GPL-2.0 | git 与 git-remote-http(s) |
| dropbear | MIT | ssh / scp / ssh-keygen / sftp |
| Node.js | MIT（含 npm / ICU / OpenSSL 等内嵌声明） | node / npm / npx |
| jq | MIT | jq |
| oniguruma | BSD-2-Clause | jq 正则引擎 |
| curl | curl licence | curl 与 git https 传输 |
| GNU bc | GPL-3.0-or-later | bc |
| OpenSSH sftp | BSD（ISC 风格） | sftp 客户端 |
| zlib | zlib License | 多个原生组件的静态依赖 |
| OpenSSL | Apache-2.0 | git / node / curl / sftp |
| PCRE2 | BSD-3-Clause | git |

Termux bootstrap 来自 Termux 社区的开源项目（termux-app / termux-packages），以 GPL-3.0 发布。构建期只把写死的 /data/data/com.termux/... 路径按等长规则替换为本应用的私有目录 /data/data/com.guncat.work/...，并合并 Python / git 等软件包，未修改上游源码仓库；复现步骤与源码获取方式见随包 licenses/THIRD_PARTY_NOTICES.md 与仓库 docs/THIRD-PARTY.md。

## 2. 原生 Python

| 组件 | 许可证 | 说明 |
| --- | --- | --- |
| CPython 3.14 | PSF-2.0 | run_command 里的 python3 与 Office Studio 引擎 |
| numpy / scipy / pandas | BSD 系列 | 本地科学计算与绘图 |
| matplotlib | PSF-2.0 + MIT / CC0 / OFL / Bitstream-Vera 等 | 绘图（字体与样例数据各有单独许可） |
| Pillow / libjpeg-turbo / libpng | HPND / IJG / libpng | 图片处理 |
| lxml / libxml2 / libxslt | BSD / MIT / BSD | XML 处理 |
| PyCryptodome | BSD-2-Clause / public domain 部分 | 加密原语 |
| python-docx / python-pptx / reportlab / openpyxl | MIT / MIT / BSD / MIT | 文档生成 |
| sympy / psutil | BSD / BSD | 符号计算、进程信息 |

完整的 Python 三方包清单、版本与许可，以随包 licenses/THIRD_PARTY_NOTICES.md（与仓库 docs/THIRD-PARTY.md 同源）为准。未包含 regex：Termux 主仓库与 TUR 都没有 arm64 构建，设备上也没有随包编译器。

## 3. Office Studio 与文档生成

| 组件 | 许可证 | 用途 |
| --- | --- | --- |
| dsh-pptx-animation | MIT | PowerPoint 平滑动画 |
| ppt-cinematic-animation | MIT | PowerPoint 电影运镜动画 |
| XlsxWriter / pypdf / openpyxl 等 Python 文档库 | BSD-2-Clause / BSD / MIT | Excel、PDF 与 Office 文档生成 |

## 4. 界面与运行时

| 组件 | 许可证 | 用途 |
| --- | --- | --- |
| React / React DOM | MIT | 界面渲染（桌面与 Android WebView 共用） |
| react-markdown / remark-gfm / KaTeX | MIT | Markdown、GFM 表格与公式渲染 |
| highlight.js | BSD-3-Clause | 代码高亮 |
| Mermaid | MIT | 图表渲染 |
| PDF.js（pdfjs-dist） | Apache-2.0 | Android 端 PDF 文本层解析与页面转图 |
| Zustand / fflate | MIT | 渲染层状态管理与 ZIP 处理 |
| Electron | MIT | 桌面端应用外壳（Android 不使用） |
| Android WebView（Chromium） | 系统组件 | Android 页面容器 |

## 5. GPL 组件说明

Termux bootstrap 整体以 GPL-3.0 分发，git 以 GPL-2.0 分发，GNU bc 以 GPL-3.0-or-later 分发。它们作为内置 Linux 用户态中的独立程序随包，不与主程序静态合并；本仓库未修改这些上游源码（Termux 路径等长替换与软件包合并见 docs/THIRD-PARTY.md），对应源码可从上游仓库获取，构建脚本随仓库提供。

完整声明和随包许可证原文可在“开源许可证全文”与“完整第三方声明”中查看。`
  );

  static readonly DOCS: LegalDoc[] = [
    LegalDocuments.AIGC,
    LegalDocuments.THIRD_PARTY
  ];

  static readonly LICENSES: LegalLicense[] = [
    new LegalLicense('mksh', 'licenses/mksh-MirOS.txt', 'MirOS licence'),
    new LegalLicense('toybox', 'licenses/toybox-0BSD.txt', '0BSD'),
    new LegalLicense('libarchive', 'licenses/libarchive-BSD-2-Clause.txt', 'BSD-2-Clause'),
    new LegalLicense('git', 'licenses/GPL-2.0.txt', 'GPL-2.0'),
    new LegalLicense('GNU bc', 'licenses/GPL-3.0.txt', 'GPL-3.0-or-later'),
    new LegalLicense('Termux bootstrap', 'licenses/GPL-3.0.txt', 'GPL-3.0'),
    new LegalLicense('Dropbear', 'licenses/dropbear-MIT.txt', 'MIT'),
    new LegalLicense('Node.js', 'licenses/node-LICENSE.txt', 'MIT + bundled'),
    new LegalLicense('jq', 'licenses/jq-MIT.txt', 'MIT'),
    new LegalLicense('Oniguruma', 'licenses/oniguruma-BSD-2-Clause.txt', 'BSD-2-Clause'),
    new LegalLicense('curl', 'licenses/curl-LICENSE.txt', 'curl licence'),
    new LegalLicense('OpenSSH sftp', 'licenses/openssh-BSD.txt', 'BSD'),
    new LegalLicense('OpenSSL', 'licenses/Apache-2.0-OpenSSL.txt', 'Apache-2.0'),
    new LegalLicense('CPython', 'licenses/CPython-LICENSE.txt', 'PSF-2.0'),
    new LegalLicense('dsh-pptx-animation', 'licenses/dsh-pptx-animation-MIT.txt', 'MIT'),
    new LegalLicense('ppt-cinematic-animation', 'licenses/ppt-cinematic-animation-MIT.txt', 'MIT'),
    new LegalLicense('React', 'licenses/react-LICENSE.txt', 'MIT'),
    new LegalLicense('React DOM', 'licenses/react-dom-LICENSE.txt', 'MIT'),
    new LegalLicense('react-markdown', 'licenses/react-markdown-LICENSE.txt', 'MIT'),
    new LegalLicense('remark-gfm', 'licenses/remark-gfm-LICENSE.txt', 'MIT'),
    new LegalLicense('KaTeX', 'licenses/katex-LICENSE.txt', 'MIT'),
    new LegalLicense('highlight.js', 'licenses/highlight.js-LICENSE.txt', 'BSD-3-Clause'),
    new LegalLicense('Mermaid', 'licenses/mermaid-LICENSE.txt', 'MIT'),
    new LegalLicense('PDF.js', 'licenses/pdfjs-dist-LICENSE.txt', 'Apache-2.0'),
    new LegalLicense('Zustand', 'licenses/zustand-LICENSE.txt', 'MIT'),
    new LegalLicense('fflate', 'licenses/fflate-LICENSE.txt', 'MIT'),
    new LegalLicense('Electron', 'licenses/electron-LICENSE.txt', 'MIT')
  ];

  static find(id: string): LegalDoc | null {
    for (let i: number = 0; i < LegalDocuments.DOCS.length; i++) {
      if (LegalDocuments.DOCS[i].id === id) {
        return LegalDocuments.DOCS[i];
      }
    }
    return null;
  }
}
