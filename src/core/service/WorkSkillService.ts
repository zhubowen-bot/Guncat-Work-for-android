// WorkSkillService: 工作模式的「技能」注册、加载与资源释放（Android · Skills v2）
// 技能 = resources/skills/<id>/ 下的标准 Agent Skill（SKILL.md + references/scripts/assets）。
// 元数据由上游 tooling/skills.py 从 frontmatter 生成到 SkillCatalog.ts，不再手写巨型注册表；
// 系统提示词只注入紧凑目录，模型通过 list_skills / load_skill 按需加载正文，
// 需要运行随包脚本时用 extract_skill_assets 释放到工作区 .skills/<id>/。
// 纯逻辑（id/白名单/预算/资源索引/释放路径）在 common/SkillRuntime.ts，与鸿蒙/桌面共用。
//
// Android 适配：
//   - 读取：context.resourceManager.getRawFileContent('skills/<id>/<file>')。桌面端直接读 resources/ 目录；
//     Android 端由 src/mobile/resources.ts 在启动时把文本（raw）与二进制（base64）资源写入 memfs
//     /guncat/resources/，因此同一条 rawfile 路径两端都成立。
//   - 写盘：extract_skill_assets 用 fileIo 写入工作区；
//   - 工具名：Android 只有 run_command（真实 bash + 内置 python3），没有 run_python / shell。
//     技能资产保持与鸿蒙字节一致（不逐文件改写），在 load_skill 返回 SKILL.md 时于正文头部
//     统一附加「Android 工具映射」短注。
import { common } from '@kit.AbilityKit';
import { fileIo } from '@kit.CoreFileKit';
import { util } from '@kit.ArkTS';
import { Constants } from '../common/Constants';
import { ToolRegistry, SkillMeta, SkillFileMeta } from '../common/ToolRegistry';
import { SkillDirectoryFormatter } from '../common/SkillDirectoryFormatter';
import { SKILL_CATALOG, SkillCatalogEntry, SkillCatalogFile } from '../common/SkillCatalog';
import { SkillRuntime, SkillFileResolution } from '../common/SkillRuntime';

export class WorkSkillService {
  // 技能是否已同步进 ToolRegistry(skill 作为首类插件)
  private static skillsSynced: boolean = false;

  private static ensureToolSkills(): void {
    if (WorkSkillService.skillsSynced) {
      return;
    }
    for (let i: number = 0; i < SKILL_CATALOG.length; i++) {
      let c: SkillCatalogEntry = SKILL_CATALOG[i];
      let meta: SkillMeta = new SkillMeta();
      meta.id = c.id;
      meta.name = c.name;
      meta.description = c.description;
      for (let f: number = 0; f < c.files.length; f++) {
        let cf: SkillCatalogFile = c.files[f];
        let fm: SkillFileMeta = new SkillFileMeta();
        fm.file = cf.file;
        fm.desc = cf.desc;
        meta.files.push(fm);
      }
      ToolRegistry.registerSkill(meta);
    }
    WorkSkillService.skillsSynced = true;
  }

  static catalogEntry(id: string): SkillCatalogEntry | null {
    return SkillRuntime.findEntry(SKILL_CATALOG, id);
  }

  static catalog(): SkillCatalogEntry[] {
    return SKILL_CATALOG;
  }

  // list_skills 输出: 按类别分组的紧凑技能清单(触发语义 + 资源数量)
  static listText(): string {
    WorkSkillService.ensureToolSkills();
    return SkillDirectoryFormatter.listText(SKILL_CATALOG);
  }

  // @deprecated 请使用 promptSectionWithMode(mode); 保留默认 full_index 兼容
  static promptSection(): string {
    WorkSkillService.ensureToolSkills();
    return SkillDirectoryFormatter.format(SKILL_CATALOG, SkillDirectoryFormatter.MODE_FULL_INDEX);
  }

  // 按目录模式生成技能提示词(full_index 完整目录 / trigger_only 渐进披露)
  static promptSectionWithMode(mode: string): string {
    WorkSkillService.ensureToolSkills();
    return SkillDirectoryFormatter.format(SKILL_CATALOG, mode);
  }

  // 交互模式的技能段: 仅列 interactive=true 的格式技能, 且不加载任何技能。
  static interactiveIndex(): string {
    WorkSkillService.ensureToolSkills();
    return SkillDirectoryFormatter.interactiveIndex(SKILL_CATALOG);
  }

  // Android 工具映射：只贴在 load_skill 返回的 SKILL.md 正文头部（reference/脚本正文不重复贴）。
  // 技能资源与鸿蒙保持字节一致，不在 433 个文件里逐条改写；这里一处覆盖全部技能正文。
  private static androidToolHint(entry: SkillCatalogEntry): string {
    let id: string = entry.id;
    let dir: string = '.skills/' + id;
    return '> 【Android 工具映射｜优先于下文任何工具名】本机没有 run_python、shell 工具，只有 run_command' +
      '（真实 bash，工作目录即工作区，内置 python3）。技能正文里要求用 run_python 或 shell 执行的步骤，' +
      '一律改用 run_command 完成：\n' +
      '> - 运行随包脚本前先调用 extract_skill_assets("' + id + '") 把技能资源释放到工作区 ' + dir + '/，' +
      '然后用 run_command 执行 `python3 ' + dir + '/scripts/xxx.py ...`（shell 脚本用 `bash ' + dir + '/scripts/xxx.sh ...`）；' +
      'extract_skill_assets 释放后文件已在工作区，可直接用 python3 运行，不要去找随包以外的路径。\n' +
      '> - 脚本若按相对路径读取同目录的模板/数据，先 `cd ' + dir + '` 再运行，或把路径写成相对工作区的完整路径。\n' +
      '> - 不要调用不存在的 run_python / shell 工具；技能里写的 `run_python ...`、`shell ...` 命令，' +
      '请改写成 `run_command` 的 command 参数（如 `run_command("python3 ' + dir + '/scripts/xxx.py --help")`）。' +
      '随包 Python 已内置 guncat_office（Office Studio）等库，python3 里可直接 import。\n\n';
  }

  private static ensureDirRecursive(dir: string): void {
    if (fileIo.accessSync(dir)) {
      return;
    }
    let parent: string = '';
    let idx: number = dir.lastIndexOf('/');
    if (idx > 0) {
      parent = dir.substring(0, idx);
    }
    if (parent !== '' && !fileIo.accessSync(parent)) {
      WorkSkillService.ensureDirRecursive(parent);
    }
    fileIo.mkdirSync(dir, true);
  }

  private static async writeRawToFile(context: common.UIAbilityContext, rawPath: string, absPath: string): Promise<void> {
    let raw: Uint8Array = await context.resourceManager.getRawFileContent(rawPath);
    let parent: string = absPath.substring(0, absPath.lastIndexOf('/'));
    WorkSkillService.ensureDirRecursive(parent);
    let file: fileIo.File = fileIo.openSync(absPath,
      fileIo.OpenMode.READ_WRITE | fileIo.OpenMode.CREATE | fileIo.OpenMode.TRUNC);
    try {
      let buffer: ArrayBuffer = raw.buffer as ArrayBuffer;
      if (raw.byteOffset !== 0 || raw.byteLength !== buffer.byteLength) {
        buffer = raw.slice().buffer as ArrayBuffer;
      }
      fileIo.writeSync(file.fd, buffer);
    } finally {
      fileIo.closeSync(file);
    }
  }

  // load_skill: 读取技能文档。只允许 SKILL.md 与 catalog 登记过的文本资源（防路径探测）。
  static async load(context: common.UIAbilityContext, skillId: string, file: string): Promise<string> {
    WorkSkillService.ensureToolSkills();
    let entry: SkillCatalogEntry | null = SkillRuntime.findEntry(SKILL_CATALOG, skillId);
    if (entry === null) {
      return 'ERROR: 未知技能 "' + skillId + '"。可用技能: ' + SkillRuntime.catalogIds(SKILL_CATALOG).join(' / ');
    }
    let res: SkillFileResolution = SkillRuntime.resolveFile(entry, file);
    if (!res.allowed) {
      return res.error;
    }
    let rawPath: string = 'skills/' + entry.id + '/' + res.target;
    if (res.binary) {
      return 'ERROR: 技能资源 ' + res.target + ' 是二进制/不可按文本加载；请先调用 extract_skill_assets("' +
        entry.id + '") 释放到工作区 .skills/' + entry.id + '/ 后直接读取/运行。';
    }
    try {
      let raw: Uint8Array = await context.resourceManager.getRawFileContent(rawPath);
      let decoder: util.TextDecoder = util.TextDecoder.create('utf-8', { ignoreBOM: true });
      let text: string = decoder.decodeToString(raw, { stream: false });
      if (text.trim() === '') {
        return 'ERROR: 技能文件为空: ' + rawPath;
      }
      if (text.length > Constants.WORK_SKILL_MAX_CHARS) {
        text = text.substring(0, Constants.WORK_SKILL_MAX_CHARS) + '\n...(过长已截断)';
      }
      let head: string = '【技能 ' + entry.id + ' · ' + res.target + '】\n';
      if (res.target === 'SKILL.md') {
        // Android 没有 run_python / shell：仅在正文头部贴一次工具映射，避免每个 reference 重复。
        head += WorkSkillService.androidToolHint(entry);
      }
      return head + text + SkillRuntime.loadFooter(entry, res);
    } catch (e) {
      let msg: string = e instanceof Error ? (e as Error).message : String(e);
      return 'ERROR: 技能文件加载失败(' + msg + '): ' + rawPath;
    }
  }

  // extract_skill_assets: 把技能的随包资源释放到工作区 .skills/<id>/，供 run_command 直接运行脚本。
  // 幂等：每次覆盖同名文件（技能升级后重跑即可拿到最新脚本）。仅允许 catalog 中登记的技能与文件。
  static async extract(context: common.UIAbilityContext, skillId: string, root: string): Promise<string> {
    WorkSkillService.ensureToolSkills();
    let entry: SkillCatalogEntry | null = SkillRuntime.findEntry(SKILL_CATALOG, skillId);
    if (entry === null) {
      return 'ERROR: 未知技能 "' + skillId + '"，可用 extract_skill_assets 的技能见 list_skills。';
    }
    if (entry.files.length === 0) {
      return '【技能 ' + entry.id + '】是纯指导型技能，没有脚本或资产需要释放；按 SKILL.md 的流程直接用现有工具执行即可。';
    }
    let destRel: string = '.skills/' + entry.id;
    let destAbs: string = root + '/' + destRel;
    let copied: string[] = [];
    try {
      WorkSkillService.ensureDirRecursive(destAbs);
      for (let i: number = 0; i < entry.files.length; i++) {
        let rel: string = entry.files[i].file;
        let targetRel: string = SkillRuntime.extractRelPath(entry.id, rel);
        if (targetRel === '') {
          return 'ERROR: 技能资源路径不安全，已拒绝释放: ' + entry.id + ' / ' + rel;
        }
        let rawPath: string = 'skills/' + entry.id + '/' + rel;
        await WorkSkillService.writeRawToFile(context, rawPath, root + '/' + targetRel);
        copied.push(targetRel);
      }
    } catch (e) {
      let msg: string = e instanceof Error ? (e as Error).message : String(e);
      return 'ERROR: 释放技能资源失败(' + msg + '): ' + entry.id;
    }
    let out: string = '【技能资源已释放】' + entry.id + ' → ' + destRel + '/（' + copied.length + ' 个文件，已覆盖旧版本）\n';
    for (let i: number = 0; i < copied.length; i++) {
      out += '- ' + copied[i] + '\n';
    }
    out += '运行方式：Android 没有 run_python / shell，请用 run_command 执行 `python3 ' + destRel + '/scripts/<脚本> --help`' +
      '（工作目录即工作区，可用相对路径；本机内置 python3 与 guncat_office 等随包库，可直接 import）。' +
      '若脚本需要以技能目录为工作目录（读取相对路径的模板/包），先 `cd ' + destRel + '`（或把其加入 sys.path）。';
    return out;
  }
}
