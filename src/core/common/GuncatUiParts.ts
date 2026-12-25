// 交互模式 (Intelligent UI) 消息体切分:
// 把一条 assistant 消息切成「普通 Markdown 片段 + guncat-ui 界面程序片段」。
//
// 支持两种交付形态(都对齐参考项目):
//   1. 非围栏(推荐, 与参考项目一致): 整条消息就是一份界面程序, 模型可在程序前写 1~2 句引导文字;
//   2. 围栏: ```guncat-ui (或 ```openui-lang) 包裹程序, 围栏外是正文;
// 其它语言的围栏(```json/```python …)一律按普通 Markdown 代码块渲染, 不当作界面。
// 裸围栏(``` 不带语言标记)要看内容: 像程序才算界面, 不像就照代码块渲染
//   —— 工作/聊天模式的回答里全是裸代码块, 一律当界面会在正文后面拖出一串空块(见 isUiProgramFence)。
//
// 关键约定:
//   - **永远至少产出一个文本片段**(没有界面程序时就是一个纯文本片段)。历史事故: 调用方
//     自己在外面判断"消息里有没有 guncat-ui 块"并在没有时跳过整段渲染, 导致普通回答一个字都不显示。
//   - 未写完的程序(流式中)也照样渲染, 只是禁用交互 —— guncat-ui lang 是按行语句,
//     已经写完的语句全部有效, 因此"截断"只会少画最后几个元素, 不会整块作废。
import {
  GuncatUiLang,
  UiProgram,
  UiElement,
  UiNode,
  UiLimits,
  GuncatUiFences,
  UiFragment
} from './GuncatUiLang';
import { GuncatUiLibrary } from './GuncatUiLibrary';
import { GuncatUiTrailer, GuncatUiSplit } from './GuncatUiRuntime';

export class GuncatUiSegType {
  static readonly TEXT: string = 'text';
  static readonly UI: string = 'ui';
}

export class GuncatUiSeg {
  type: string = GuncatUiSegType.TEXT;
  text: string = '';
  // 文本片段的渲染 key: 内容变化时递增, 父组件据此强制重建 RichTextView。
  // 真机事故: 卡片后面的正文只显示一两个字, 刷新后才完整 —— 渲染库复用了同一个
  // RichTextView 实例而没有重新排版尾部文本, 所以尾部文本必须有独立且可变的 key。
  renderKey: number = 0;
  // UI 片段: 程序是否已写完(流式中为 false)
  complete: boolean = true;
  // 未写完但本轮产出已结束(输出被截断/中断): 按"未完成"静态渲染, 不再显示"生成中"
  truncated: boolean = false;
  // 解析出的界面程序
  program: UiProgram | null = null;
  // 块内原文(诊断 / "查看原始输出"用)
  raw: string = '';
  // 界面标题(从首个 CardHeader 或 InlineHeader 取, 用于回传消息前缀)
  title: string = '';
  // 该消息的绑定值 JSON(从正文尾标记里取)
  stateJson: string = '';
  // 是否为围栏承载
  fenced: boolean = false;
  // 程序是否有可渲染内容
  empty: boolean = false;
}

export class GuncatUiParts {
  segments: GuncatUiSeg[] = [];
  // 是否至少有一个界面程序片段(可解析)
  hasUi: boolean = false;
  // 是否至少有一个界面片段(含解析失败的)
  hasUiSeg: boolean = false;
  // 消息携带的绑定值 JSON
  stateJson: string = '';
  // 去除界面程序后的纯文本(用于复制/导出/标题生成)
  textOnly: string = '';

  static build(content: string, finalized: boolean = false): GuncatUiParts {
    let parts: GuncatUiParts = new GuncatUiParts();
    if (content === null || content === undefined || content === '') {
      return parts;
    }
    GuncatUiLibrary.init();
    // 1) 拆掉状态尾标记: 它不参与渲染, 但要交给界面组件恢复绑定值
    let split: GuncatUiSplit = GuncatUiTrailer.split(content);
    parts.stateJson = split.stateJson;
    let body: string = split.body;
    if (body === '') {
      return parts;
    }
    // 2) 按围栏切成片段; 正文累积到 pending, 遇到界面片段先冲刷成文本片段
    let fragments: UiFragment[] = GuncatUiFences.split(body);
    let pending: string = '';
    for (let i: number = 0; i < fragments.length; i++) {
      let f: UiFragment = fragments[i];
      if (f.fence) {
        if (GuncatUiParts.isUiProgramFence(f)) {
          pending = GuncatUiParts.flushText(parts, pending);
          GuncatUiParts.appendProgram(parts, f.text, f.complete, finalized, true);
        } else {
          pending = pending + GuncatUiParts.renderCodeFence(f);
        }
        continue;
      }
      // 非围栏正文: 可能整段就是一份界面程序(参考项目的默认形态)
      if (GuncatUiParts.looksLikeProgram(f.text)) {
        let cut: number = GuncatUiParts.firstStatementLine(f.text);
        if (cut > 0) {
          pending = pending + f.text.substring(0, cut);
        }
        pending = GuncatUiParts.flushText(parts, pending);
        GuncatUiParts.appendProgram(parts, cut > 0 ? f.text.substring(cut) : f.text,
          true, finalized, false);
      } else {
        pending = pending + f.text;
      }
    }
    GuncatUiParts.flushText(parts, pending);

    if (parts.segments.length === 0) {
      // 极端兜底: 什么都没有时也产出一个可渲染的文本片段
      let seg: GuncatUiSeg = new GuncatUiSeg();
      seg.text = body;
      parts.segments.push(seg);
    }
    if (parts.hasUiSeg) {
      // 把状态回填给所有界面片段
      for (let i: number = 0; i < parts.segments.length; i++) {
        let seg2: GuncatUiSeg = parts.segments[i];
        if (seg2.type === GuncatUiSegType.UI) {
          seg2.stateJson = parts.stateJson;
        }
      }
    }
    let joined: string = '';
    for (let i: number = 0; i < parts.segments.length; i++) {
      if (parts.segments[i].type === GuncatUiSegType.TEXT) {
        joined = joined + parts.segments[i].text;
      }
    }
    parts.textOnly = joined;
    return parts;
  }

  // 把累积的正文落成一个文本片段(纯空白则丢弃)
  private static flushText(parts: GuncatUiParts, pending: string): string {
    if (pending.trim() === '') {
      return '';
    }
    let seg: GuncatUiSeg = new GuncatUiSeg();
    seg.type = GuncatUiSegType.TEXT;
    seg.text = pending;
    parts.segments.push(seg);
    return '';
  }

  /**
   * 这个围栏该当界面程序，还是当普通代码块交回 Markdown 渲染。
   *
   * 写明 `guncat-ui` / `openui-lang` 的一律算界面（模型明确表了意图，解析不出来也要给诊断）。
   * 裸围栏（没有语言标记）不能只看围栏本身：交互模式确实常把程序直接塞进 ``` 里，
   * 但工作/聊天模式的回答里满是裸代码块 —— 工具回显、公式、命令示例，每一个都会变成一个
   * 解析不出根节点的界面片段，正文后面就拖出一串「界面程序为空」的空块。
   * 所以按内容判：和非围栏路径用的是同一把尺子（looksLikeProgram），不像程序就当代码块。
   */
  private static isUiProgramFence(f: UiFragment): boolean {
    if (GuncatUiFences.isExplicitUiFence(f.info)) {
      return true;
    }
    return f.info.trim() === '' && GuncatUiParts.looksLikeProgram(f.text);
  }

  // 一段文本是否像界面程序: 至少 1 行**组件语句** + (总语句 ≥2 或含 root 行)
  //
  // 为什么绑定语句不能单独把一段文本定性成程序: 行内 LaTeX 公式 `$AD = 50$`、
  // `$AH = AB\cos 60^\circ = …$` 与 `$var = "7d"` 绑定声明长得一模一样。此前
  // 「2 行语句」的口径把整篇数学解答的后半段认成了界面程序 —— 正文在第一个公式行
  // 处截断，后面拖一个「界面程序为空」的空块（用户报障：混杂 LaTeX 的回答中间
  // 渲染不出来）。没有组件调用就画不出界面，绑定语句再多也不成立。
  private static looksLikeProgram(text: string): boolean {
    let lines: string[] = text.split('\n');
    let hits: number = 0;
    let components: number = 0;
    let rootHit: boolean = false;
    for (let i: number = 0; i < lines.length && i < 120; i++) {
      let line: string = lines[i].trim();
      if (line === '' || line.charAt(0) === '#') {
        continue;
      }
      if (GuncatUiParts.componentLine(line)) {
        hits++;
        components++;
        if (line.indexOf('root') === 0) {
          rootHit = true;
        }
      } else if (GuncatUiParts.bindingLine(line)) {
        hits++;
      }
      if (components > 0 && hits >= 2) {
        return true;
      }
    }
    return components > 0 && hits === 1 && rootHit;
  }

  // 第一个语句行的起始偏移
  private static firstStatementLine(text: string): number {
    let lines: string[] = text.split('\n');
    let offset: number = 0;
    for (let i: number = 0; i < lines.length; i++) {
      let line: string = lines[i];
      let trimmed: string = line.trim();
      if (trimmed !== '' && GuncatUiParts.statementLine(trimmed)) {
        return offset;
      }
      offset += line.length + 1;
    }
    return -1;
  }

  // 语句行: 组件语句或绑定声明(用于定位程序正文的起点)
  private static statementLine(line: string): boolean {
    return GuncatUiParts.componentLine(line) || GuncatUiParts.bindingLine(line);
  }

  // `name = Component(` 形态; 组件名必须是库内已知组件, 避免把散文里的 `x = Y(` 误当程序
  private static componentLine(line: string): boolean {
    let eq: number = line.indexOf('=');
    if (eq <= 0) {
      return false;
    }
    let lhs: string = line.substring(0, eq).trim();
    if (lhs === '' || lhs.indexOf(' ') >= 0 || lhs.indexOf('(') >= 0 || lhs.indexOf(')') >= 0) {
      return false;
    }
    let first: string = lhs.charAt(0);
    let lhsOk: boolean = (first >= 'a' && first <= 'z') || (first >= 'A' && first <= 'Z') ||
      first === '_' || first === '$';
    if (!lhsOk) {
      return false;
    }
    for (let i: number = 0; i < lhs.length; i++) {
      let c: string = lhs.charAt(i);
      let ok: boolean = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
        (c >= '0' && c <= '9') || c === '_' || c === '$';
      if (!ok) {
        return false;
      }
    }
    let rhs: string = line.substring(eq + 1).trim();
    if (rhs === '') {
      return false;
    }
    let paren: number = rhs.indexOf('(');
    if (paren <= 0) {
      return false;
    }
    let name: string = rhs.substring(0, paren);
    if (name === '') {
      return false;
    }
    let head: string = name.charAt(0);
    if (!(head >= 'A' && head <= 'Z')) {
      return false;
    }
    for (let i: number = 0; i < name.length; i++) {
      let c: string = name.charAt(i);
      let ok: boolean = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
        (c >= '0' && c <= '9') || c === '_';
      if (!ok) {
        return false;
      }
    }
    return GuncatUiLibrary.isKnown(name);
  }

  /**
   * `$var = "7d"` / `$amount = 30` 形态的绑定声明。
   *
   * 与行内 LaTeX 公式的区分是硬要求（用户报障的根因）:
   *   · 公式带 LaTeX 命令（`$AH = AB\cos 60^\circ$`）—— 反斜杠不是绑定语法；
   *   · 公式整行还有第二个 `$`（`$AD = 50$` 的闭合符）—— 绑定声明只会有一个 `$`；
   *   · 绑定值一定是字面量或简单表达式开头（引号 / 数字 / 数组 / 对象 / true 等），
   *     不会是 `AB\cos…` 这种以字母开头的散文或公式。
   * 宁可在极端情况下少认一行绑定（那行会留在正文里可见），也不能把整篇正文吞进程序。
   */
  private static bindingLine(line: string): boolean {
    if (line.charAt(0) !== '$') {
      return false;
    }
    let eq: number = line.indexOf('=');
    if (eq <= 1) {
      return false;
    }
    let lhs: string = line.substring(0, eq).trim();
    if (lhs.length < 2) {
      return false;
    }
    // 变量名: `$` + 标识符
    for (let i: number = 1; i < lhs.length; i++) {
      let c: string = lhs.charAt(i);
      let ok: boolean = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
        (c >= '0' && c <= '9') || c === '_';
      if (!ok) {
        return false;
      }
    }
    let rhs: string = line.substring(eq + 1).trim();
    if (rhs === '') {
      return false;
    }
    if (rhs.indexOf('\\') >= 0 || rhs.indexOf('$') >= 0) {
      return false;
    }
    let c0: string = rhs.charAt(0);
    if (c0 === '"' || c0 === '\'' || c0 === '[' || c0 === '{' || c0 === '-' || c0 === '+') {
      return true;
    }
    if (c0 >= '0' && c0 <= '9') {
      return true;
    }
    return rhs === 'true' || rhs === 'false' || rhs === 'null' ||
      rhs.indexOf('true ') === 0 || rhs.indexOf('false ') === 0 || rhs.indexOf('null ') === 0;
  }

  private static appendProgram(parts: GuncatUiParts, body: string, complete: boolean,
    finalized: boolean, fenced: boolean): void {
    let program: UiProgram = GuncatUiLang.parse(body);
    let seg: GuncatUiSeg = new GuncatUiSeg();
    seg.type = GuncatUiSegType.UI;
    seg.complete = complete && !program.incomplete;
    seg.truncated = !seg.complete && finalized;
    seg.program = program;
    seg.raw = body;
    seg.fenced = fenced;
    seg.title = GuncatUiParts.titleOf(program);
    seg.empty = program.root === null;
    parts.segments.push(seg);
    parts.hasUiSeg = true;
    if (program.root !== null) {
      parts.hasUi = true;
    }
  }

  // 还原非界面语言的围栏, 交回 Markdown 渲染(代码块)
  private static renderCodeFence(f: UiFragment): string {
    let body: string = '```' + f.info + '\n' + f.text;
    if (!f.complete) {
      return body;
    }
    return body + '```';
  }

  // 从程序里取一个标题: 优先 root 的第一个 CardHeader / InlineHeader
  private static titleOf(program: UiProgram): string {
    if (program.root === null) {
      return '';
    }
    let kids: UiElement[] = UiNode.elementList(program.root, 'children');
    for (let i: number = 0; i < kids.length; i++) {
      let child: UiElement = kids[i];
      if (child.type === 'CardHeader') {
        let title: string = UiNode.str(child, 'title', '');
        if (title !== '') {
          return title;
        }
      }
      if (child.type === 'InlineHeader') {
        let heading: string = UiNode.str(child, 'heading', '');
        if (heading !== '') {
          return heading;
        }
      }
    }
    return '';
  }

  // 该消息里是否含有界面程序(用于决定是否启用可交互渲染路径)
  static hasProgram(content: string): boolean {
    if (content === null || content === undefined || content === '') {
      return false;
    }
    let split: GuncatUiSplit = GuncatUiTrailer.split(content);
    if (GuncatUiFences.hasExplicitUiFence(split.body)) {
      return true;
    }
    return GuncatUiLang.looksLikeProgram(split.body);
  }

  // 消息里所有界面程序拼起来的纯文本(用于复制/导出/标题生成)
  static textOnly(content: string): string {
    return GuncatUiParts.build(content, true).textOnly;
  }

  // ===== 一句话总结 =====
  //
  // 每份交互界面回答的底部固定展示一条「一句话总结」(对齐鸿蒙 8.0):
  //   1. 正常: 模型按提示词在 root Card 末尾写 Summary("..."), 渲染层把它从原位移到卡片流
  //      末尾统一渲染, 不在原位置重复; 有多条时以最后一条为准, 其余不再就地渲染。
  //   2. 兜底: 模型漏写 Summary 时从正文首段(TextContent / Callout / TextCallout)或标题
  //      (CardHeader)摘首句, 再退到普通文本(Text / BoldText / InlineHeader / MarkDownRenderer);
  //      不编造新内容。界面输出被截断时也按同一口径兜底照常显示。
  static explicitSummary(root: UiElement | null): string {
    if (root === null) {
      return '';
    }
    return GuncatUiParts.lastSummary(root, 0);
  }

  private static lastSummary(el: UiElement, depth: number): string {
    if (depth > 12) {
      return '';
    }
    let found: string = '';
    if (el.type === 'Summary') {
      let own: string = UiNode.str(el, 'text', '').trim();
      if (own !== '') {
        found = own;
      }
    }
    let keys: string[] = Object.keys(el.props);
    for (let i: number = 0; i < keys.length; i++) {
      let v: Object = el.props[keys[i]];
      let got: string = GuncatUiParts.summaryFromValue(v, depth + 1);
      if (got !== '') {
        found = got;
      }
    }
    return found;
  }

  private static summaryFromValue(v: Object, depth: number): string {
    if (depth > 12) {
      return '';
    }
    if (v instanceof UiElement) {
      return GuncatUiParts.lastSummary(v as UiElement, depth);
    }
    if (v instanceof Array) {
      let arr: Object[] = v as Object[];
      let found: string = '';
      for (let j: number = 0; j < arr.length; j++) {
        let got: string = GuncatUiParts.summaryFromValue(arr[j], depth);
        if (got !== '') {
          found = got;
        }
      }
      return found;
    }
    return '';
  }

  // 兜底文案: 只在没有显式 Summary 时计算; 有显式 Summary 返回空串(渲染层不重复展示)。
  static fallbackSummary(root: UiElement | null, plainText: string = ''): string {
    if (root === null) {
      let raw: string = plainText.replace(/\s+/g, ' ').trim();
      return raw === '' ? '' : GuncatUiParts.firstSentence(raw);
    }
    if (GuncatUiParts.explicitSummary(root) !== '') {
      return '';
    }
    let prose: string[] = [];
    GuncatUiParts.collectSummaryText(root, prose, 0, 0);
    if (prose.length > 0) {
      return GuncatUiParts.firstSentence(prose[0]);
    }
    let titles: string[] = [];
    GuncatUiParts.collectSummaryText(root, titles, 0, 1);
    if (titles.length > 0) {
      return GuncatUiParts.firstSentence(titles[0]);
    }
    let plain: string[] = [];
    GuncatUiParts.collectSummaryText(root, plain, 0, 2);
    if (plain.length > 0) {
      return GuncatUiParts.firstSentence(plain[0]);
    }
    let outside: string = plainText.replace(/\s+/g, ' ').trim();
    return outside === '' ? '' : GuncatUiParts.firstSentence(outside);
  }

  // 按界面顺序收集可当总结的原文: mode 0=正文(TextContent / Callout / TextCallout),
  // 1=标题(CardHeader), 2=普通文本(Text / BoldText / InlineHeader / MarkDownRenderer)。
  private static collectSummaryText(el: UiElement, out: string[], depth: number, mode: number): void {
    if (depth > 12 || out.length > 0) {
      return;
    }
    let type: string = el.type;
    if (mode === 0) {
      if (type === 'TextContent') {
        let text: string = UiNode.str(el, 'text', '').trim();
        if (text !== '') {
          out.push(text);
          return;
        }
      } else if (type === 'Callout' || type === 'TextCallout') {
        let desc: string = UiNode.str(el, 'description', '').trim();
        if (desc === '') {
          desc = UiNode.str(el, 'title', '').trim();
        }
        if (desc !== '') {
          out.push(desc);
          return;
        }
      }
    } else if (mode === 1) {
      if (type === 'CardHeader') {
        let title: string = UiNode.str(el, 'title', '').trim();
        if (title !== '') {
          out.push(title);
          return;
        }
      }
    } else {
      let plain: string = '';
      if (type === 'Text' || type === 'BoldText') {
        plain = UiNode.str(el, 'value', '').trim();
      } else if (type === 'InlineHeader') {
        plain = UiNode.str(el, 'heading', '').trim();
        if (plain === '') {
          plain = UiNode.str(el, 'description', '').trim();
        }
      } else if (type === 'MarkDownRenderer') {
        plain = UiNode.str(el, 'textMarkdown', '').trim();
      }
      if (plain !== '') {
        out.push(plain);
        return;
      }
    }
    let keys: string[] = Object.keys(el.props);
    for (let i: number = 0; i < keys.length; i++) {
      let v: Object = el.props[keys[i]];
      if (v instanceof UiElement) {
        GuncatUiParts.collectSummaryText(v as UiElement, out, depth + 1, mode);
      } else if (v instanceof Array) {
        let arr: Object[] = v as Object[];
        for (let j: number = 0; j < arr.length; j++) {
          if (arr[j] instanceof UiElement) {
            GuncatUiParts.collectSummaryText(arr[j] as UiElement, out, depth + 1, mode);
          }
        }
      }
    }
  }

  // 取首句并压成单行(对齐鸿蒙 GuncatUiView.firstSentence): 去掉行内 Markdown 记号,
  // 在句末标点处截断, 超长补省略号(只用于兜底; 模型显式写的 Summary 原文完整展示)。
  private static firstSentence(raw: string): string {
    let s: string = raw.replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
    if (s === '') {
      return '';
    }
    let end: number = -1;
    for (let i: number = 0; i < s.length; i++) {
      let ch: string = s.charAt(i);
      if (ch === '。' || ch === '！' || ch === '？' || ch === '；' || ch === ';') {
        end = i;
        break;
      }
    }
    if (end >= 0) {
      s = s.substring(0, end + 1);
    }
    if (s.length > 56) {
      s = s.substring(0, 55) + '…';
    }
    return s;
  }

  // 可读摘要: 正文文本 + 界面里用户能看到的关键文字(标题/段落/指标/表格)。
  // 用途: 复制为纯文本、导出 Word、生成会话标题 —— 这三处都不该出现程序源码。
  static plainSummary(content: string): string {
    let parts: GuncatUiParts = GuncatUiParts.build(content, true);
    let blocks: string[] = [];
    for (let i: number = 0; i < parts.segments.length; i++) {
      let seg: GuncatUiSeg = parts.segments[i];
      if (seg.type === GuncatUiSegType.TEXT) {
        let t: string = seg.text.trim();
        if (t !== '') {
          blocks.push(t);
        }
        continue;
      }
      if (seg.program !== null && seg.program.root !== null) {
        let lines: string[] = [];
        GuncatUiParts.collectPlain(seg.program.root, lines, 0);
        if (lines.length > 0) {
          blocks.push(lines.join('\n'));
        }
      }
    }
    return blocks.join('\n\n');
  }

  private static collectPlain(el: UiElement, out: string[], depth: number): void {
    if (depth > UiLimits.MAX_DEPTH) {
      return;
    }
    let type: string = el.type;
    // 标题类: 前面空一行, 便于阅读
    if (type === 'CardHeader') {
      let title: string = UiNode.str(el, 'title', '');
      if (title !== '') {
        out.push('');
        out.push('## ' + title);
      }
      let subtitle: string = UiNode.str(el, 'subtitle', '');
      if (subtitle !== '') {
        out.push(subtitle);
      }
      return;
    }
    if (type === 'InlineHeader') {
      let heading: string = UiNode.str(el, 'heading', '');
      if (heading !== '') {
        out.push('');
        out.push('### ' + heading);
      }
      let desc: string = UiNode.str(el, 'description', '');
      if (desc !== '') {
        out.push(desc);
      }
      return;
    }
    if (type === 'Table') {
      GuncatUiParts.appendTable(el, out);
      return;
    }
    if (type === 'CodeBlock') {
      out.push('```' + UiNode.str(el, 'language', '') );
      out.push(UiNode.str(el, 'codeString', ''));
      out.push('```');
      return;
    }
    // 普通文本类字段
    let fields: string[] = ['text', 'heading', 'title', 'value', 'label', 'description',
      'body', 'details', 'trigger', 'textMarkdown'];
    for (let i: number = 0; i < fields.length; i++) {
      let v: string = UiNode.str(el, fields[i], '');
      if (v !== '') {
        out.push(v);
      }
    }
    // 递归子元素
    let names: string[] = Object.keys(el.props);
    for (let i: number = 0; i < names.length; i++) {
      let v: Object | undefined = el.props[names[i]];
      if (v === undefined || v === null) {
        continue;
      }
      if (v instanceof UiElement) {
        GuncatUiParts.collectPlain(v as UiElement, out, depth + 1);
      } else if (v instanceof Array) {
        let arr: Object[] = v as Object[];
        for (let j: number = 0; j < arr.length; j++) {
          if (arr[j] instanceof UiElement) {
            GuncatUiParts.collectPlain(arr[j] as UiElement, out, depth + 1);
          }
        }
      }
    }
  }

  private static appendTable(el: UiElement, out: string[]): void {
    let cols: UiElement[] = UiNode.elementList(el, 'columns');
    if (cols.length === 0) {
      return;
    }
    let data: string[][] = [];
    let maxLen: number = 0;
    for (let i: number = 0; i < cols.length; i++) {
      let raw: Object | null = UiNode.raw(cols[i], 'data');
      let values: string[] = [];
      if (raw instanceof Array) {
        let arr: Object[] = raw as Object[];
        for (let j: number = 0; j < arr.length && j < 40; j++) {
          values.push(arr[j] === null ? '' : String(arr[j]));
        }
      } else if (raw !== null) {
        values.push(String(raw));
      }
      data.push(values);
      if (values.length > maxLen) {
        maxLen = values.length;
      }
    }
    let head: string[] = [];
    for (let i: number = 0; i < cols.length; i++) {
      head.push(UiNode.str(cols[i], 'label', ''));
    }
    out.push('');
    out.push('| ' + head.join(' | ') + ' |');
    let sep: string[] = [];
    for (let i: number = 0; i < cols.length; i++) {
      sep.push('---');
    }
    out.push('| ' + sep.join(' | ') + ' |');
    for (let r: number = 0; r < maxLen; r++) {
      let row: string[] = [];
      for (let c: number = 0; c < cols.length; c++) {
        row.push(r < data[c].length ? data[c][r] : '');
      }
      out.push('| ' + row.join(' | ') + ' |');
    }
  }

  // 界面程序是否残缺到需要重做(没有任何根节点)。
  // 只认**写明**的界面围栏（`guncat-ui` / `openui-lang`）或看上去像程序的正文：
  // 裸代码块（``` 不带语言）是工作 / 聊天 / 交互模式里都常见的回答形态，不是界面意图
  // —— 此前把裸围栏也算界面，交互模式里任何一段带裸代码块的普通回答都会被多打一次
  // 补救请求，并追加一条「界面已重新生成」。
  static needsRepair(content: string): boolean {
    if (content === null || content === undefined || content === '') {
      return false;
    }
    let split: GuncatUiSplit = GuncatUiTrailer.split(content);
    if (GuncatUiFences.hasExplicitUiFence(split.body) || GuncatUiLang.looksLikeProgram(split.body)) {
      let parts: GuncatUiParts = GuncatUiParts.build(content, true);
      return !parts.hasUi;
    }
    return false;
  }

  // 最后一个未闭合界面围栏的正文(流式占位判断)
  static lastOpenBody(content: string): string {
    let split: GuncatUiSplit = GuncatUiTrailer.split(content);
    return GuncatUiFences.lastOpenBody(split.body);
  }
}
