// WorkspaceManagerService: 文件管理页的业务内核（浏览 / 预览 / 重命名 / 删除 / 新建文件夹 / 上传 / 打包 / AIGC 分享副本）。
//
// 与鸿蒙 8.0 的 WorkFileService 新增 helpers 对齐：所有写操作都直接落在会话真实工作区目录，
// 历史对话与文件管理页共享同一份文件。改名/删除/新建文件夹/上传/打包/AIGC 分享副本一律委托
// WFS 的 8.0 helpers（FileObservation 编辑登记、文件树快照与 Office 全文缓存的失效由 WFS 负责）。
// 本文件只做文件系统与纯数据，不依赖 Electron / WebView。
import fs from 'node:fs'
import path from 'node:path'
import { Constants } from '../common/Constants'
import { WorkFileService } from './WorkFileService'

/** 页内文本预览上限：128 KB（仅预览前 N 字节，超出时标注截断） */
export const PREVIEW_TEXT_MAX_BYTES: number = 128 * 1024;
/** 页内二进制（图片）预览上限：与 workspace.readBinary 同一口径 */
export const PREVIEW_BINARY_MAX_BYTES: number = 16 * 1024 * 1024;

/** 可直接页内阅读的纯文本类扩展名（对齐鸿蒙 WorkspaceManagerPage.TEXT_PREVIEW_EXTS） */
export const TEXT_PREVIEW_EXTS: string[] = [
  'txt', 'md', 'markdown', 'json', 'jsonl', 'csv', 'tsv', 'log', 'xml', 'yaml', 'yml',
  'toml', 'ini', 'conf', 'cfg', 'properties', 'env', 'plist', 'html', 'htm', 'css',
  'js', 'mjs', 'jsx', 'ts', 'tsx', 'py', 'java', 'kt', 'kts', 'c', 'h', 'cpp', 'hpp',
  'cs', 'go', 'rs', 'rb', 'php', 'sql', 'sh', 'bash', 'bat', 'gradle', 'swift', 'dart', 'r'
];

/** 页内图片预览支持的格式（svg / heic 等交给系统预览） */
export const INLINE_IMAGE_EXTS: string[] = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'];

export interface WorkspaceManagerEntry {
  name: string;
  /** 相对工作区根的路径（'/' 分隔，无首尾斜杠，目录也不带尾斜杠） */
  path: string;
  isDirectory: boolean;
  size: number;
  /** 修改时间（毫秒） */
  modifiedAt: number;
}

export interface WorkspaceSpaceMeta {
  conversationId: string;
  title: string;
  agentId: string;
  mode: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceManagerSpace extends WorkspaceSpaceMeta {
  /** 工作区根目录修改时间（毫秒） */
  mtime: number;
  /** 根目录下是否有任意条目（文件管理主列表据此过滤空工作区；只看根一层） */
  hasEntries: boolean;
  /** 工作区内的文件总数（递归，用于卡片信息） */
  fileCount: number;
  /** 工作区内的文件夹总数（递归） */
  dirCount: number;
}

export interface WorkspaceManagerTextPreview {
  text: string;
  truncated: boolean;
  size: number;
  limit: number;
}

export interface WorkspaceManagerBinaryPreview {
  dataUrl: string;
  mimeType: string;
  size: number;
}

export interface WorkspaceManagerResult {
  ok: boolean;
  error?: string;
}

export interface WorkspaceManagerUploadOutcome {
  names: string[];
  imported: number;
  failed: string[];
}

export class WorkspaceManagerService {
  // ===== 路径与基础工具 =====

  static workspaceRoot(context: Parameters<typeof WorkFileService.workspaceRoot>[0], convId: string): string {
    return WorkFileService.workspaceRoot(context, convId);
  }

  /** 工作区根目录下是否有条目（只看根一层；空子目录不算，根里有空子目录则算有内容） */
  static hasEntries(context: Parameters<typeof WorkFileService.workspaceRoot>[0], convId: string): boolean {
    try {
      return WorkFileService.workspaceRootHasEntries(context, convId);
    } catch {
      return false;
    }
  }

  /** 把相对路径规范成段（'' = 根）；非法（绝对路径 / '..' / 盘符 / 空字节）返回 null */
  static relSegments(rel: string): string[] | null {
    const clean: string = (rel ?? '').replace(/\\/g, '/').trim();
    if (clean === '' || clean === '.' || clean === './') {
      return [];
    }
    if (clean.startsWith('/') || clean.indexOf('\0') !== -1 || /^[A-Za-z]:/.test(clean)) {
      return null;
    }
    const out: string[] = [];
    const parts: string[] = clean.split('/');
    for (let i = 0; i < parts.length; i++) {
      const seg: string = parts[i];
      if (seg === '' || seg === '.') {
        continue;
      }
      if (seg === '..') {
        return null;
      }
      out.push(seg);
    }
    return out;
  }

  static cleanRel(rel: string): string {
    const segs: string[] | null = WorkspaceManagerService.relSegments(rel);
    return segs === null ? '' : segs.join('/');
  }

  /** 安全解析到工作区内的绝对路径；越界返回 null */
  static resolveInside(root: string, rel: string): string | null {
    const segs: string[] | null = WorkspaceManagerService.relSegments(rel);
    if (segs === null) {
      return null;
    }
    const base: string = path.resolve(root);
    const abs: string = path.resolve(base, ...segs);
    if (abs !== base && !abs.startsWith(base + path.sep)) {
      return null;
    }
    return abs;
  }

  static baseName(rel: string): string {
    const clean: string = WorkspaceManagerService.cleanRel(rel);
    const cut: number = clean.lastIndexOf('/');
    return cut >= 0 ? clean.substring(cut + 1) : clean;
  }

  static extOf(name: string): string {
    const clean: string = name.endsWith('/') ? name.substring(0, name.length - 1) : name;
    const dot: number = clean.lastIndexOf('.');
    if (dot < 0 || dot === clean.length - 1) {
      return '';
    }
    return clean.substring(dot + 1).toLowerCase();
  }

  static isTextPreviewExt(name: string): boolean {
    return TEXT_PREVIEW_EXTS.indexOf(WorkspaceManagerService.extOf(name)) !== -1;
  }

  static isInlineImageExt(name: string): boolean {
    return INLINE_IMAGE_EXTS.indexOf(WorkspaceManagerService.extOf(name)) !== -1;
  }

  static mimeTypeForFile(filePath: string): string {
    switch (path.extname(filePath).toLowerCase()) {
      case '.png':
        return 'image/png';
      case '.jpg':
      case '.jpeg':
        return 'image/jpeg';
      case '.gif':
        return 'image/gif';
      case '.webp':
        return 'image/webp';
      case '.bmp':
        return 'image/bmp';
      case '.svg':
        return 'image/svg+xml';
      case '.ico':
        return 'image/x-icon';
      case '.avif':
        return 'image/avif';
      case '.pdf':
        return 'application/pdf';
      case '.docx':
        return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      case '.doc':
        return 'application/msword';
      case '.xlsx':
        return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      case '.xls':
        return 'application/vnd.ms-excel';
      case '.pptx':
        return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      case '.ppt':
        return 'application/vnd.ms-powerpoint';
      case '.zip':
        return 'application/zip';
      case '.txt':
      case '.md':
      case '.markdown':
      case '.log':
      case '.csv':
      case '.json':
      case '.yaml':
      case '.yml':
        return 'text/plain; charset=utf-8';
      case '.html':
      case '.htm':
        return 'text/html; charset=utf-8';
      case '.mp4':
        return 'video/mp4';
      case '.mp3':
        return 'audio/mpeg';
      default:
        return 'application/octet-stream';
    }
  }

  // ===== 工作区主列表 =====

  static spaceInfo(
    context: Parameters<typeof WorkFileService.workspaceRoot>[0],
    meta: WorkspaceSpaceMeta
  ): WorkspaceManagerSpace | null {
    if (meta.conversationId === '') {
      return null;
    }
    try {
      const root: string = WorkspaceManagerService.workspaceRoot(context, meta.conversationId);
      if (!fs.existsSync(root)) {
        return null;
      }
      const stat: fs.Stats = fs.statSync(root);
      if (!stat.isDirectory()) {
        return null;
      }
      // 根目录为空的工作区不在主列表出现（只过滤这一层；内部空子目录照常显示）
      if (fs.readdirSync(root).length === 0) {
        return null;
      }
      const counts: { files: number; dirs: number } = WorkspaceManagerService.countTree(root, 0);
      return {
        conversationId: meta.conversationId,
        title: meta.title,
        agentId: meta.agentId,
        mode: meta.mode,
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt,
        mtime: stat.mtimeMs,
        hasEntries: true,
        fileCount: counts.files,
        dirCount: counts.dirs
      };
    } catch {
      return null;
    }
  }

  /** 递归统计工作区文件/文件夹数（用于卡片信息；深度与条目数设上限，避免异常目录拖垮页面） */
  private static countTree(dir: string, depth: number): { files: number; dirs: number } {
    const out: { files: number; dirs: number } = { files: 0, dirs: 0 };
    if (depth > 8) {
      return out;
    }
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      return out;
    }
    for (let i = 0; i < names.length; i++) {
      if (out.files + out.dirs >= 2000) {
        break;
      }
      const abs: string = dir + path.sep + names[i];
      try {
        const st: fs.Stats = fs.statSync(abs);
        if (st.isDirectory()) {
          out.dirs++;
          const sub = WorkspaceManagerService.countTree(abs, depth + 1);
          out.files += sub.files;
          out.dirs += sub.dirs;
        } else {
          out.files++;
        }
      } catch {
        // 忽略扫描期间消失的条目
      }
    }
    return out;
  }

  static listSpaces(
    context: Parameters<typeof WorkFileService.workspaceRoot>[0],
    metas: WorkspaceSpaceMeta[]
  ): WorkspaceManagerSpace[] {
    const out: WorkspaceManagerSpace[] = [];
    for (let i = 0; i < metas.length; i++) {
      const info: WorkspaceManagerSpace | null = WorkspaceManagerService.spaceInfo(context, metas[i]);
      if (info !== null) {
        out.push(info);
      }
    }
    return out;
  }

  // ===== 目录浏览 =====

  static listDir(
    context: Parameters<typeof WorkFileService.workspaceRoot>[0],
    convId: string,
    rel: string = ''
  ): WorkspaceManagerEntry[] {
    const root: string = WorkspaceManagerService.workspaceRoot(context, convId);
    const segs: string[] | null = WorkspaceManagerService.relSegments(rel);
    if (segs === null) {
      return [];
    }
    const dir: string | null = WorkspaceManagerService.resolveInside(root, rel);
    if (dir === null) {
      return [];
    }
    try {
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        return [];
      }
    } catch {
      return [];
    }
    const dirs: Array<{ name: string; abs: string; stat: fs.Stats }> = [];
    const files: Array<{ name: string; abs: string; stat: fs.Stats }> = [];
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      return [];
    }
    for (let i = 0; i < names.length; i++) {
      const name: string = names[i];
      const abs: string = path.join(dir, name);
      let stat: fs.Stats;
      try {
        stat = fs.statSync(abs);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        dirs.push({ name, abs, stat });
      } else if (stat.isFile()) {
        files.push({ name, abs, stat });
      }
    }
    const byName = (a: { name: string }, b: { name: string }): number =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    dirs.sort(byName);
    files.sort(byName);
    const prefix: string = segs.join('/');
    const out: WorkspaceManagerEntry[] = [];
    for (let i = 0; i < dirs.length; i++) {
      out.push({
        name: dirs[i].name,
        path: prefix === '' ? dirs[i].name : prefix + '/' + dirs[i].name,
        isDirectory: true,
        size: 0,
        modifiedAt: dirs[i].stat.mtimeMs
      });
    }
    for (let i = 0; i < files.length; i++) {
      out.push({
        name: files[i].name,
        path: prefix === '' ? files[i].name : prefix + '/' + files[i].name,
        isDirectory: false,
        size: files[i].stat.size,
        modifiedAt: files[i].stat.mtimeMs
      });
    }
    return out;
  }

  // ===== 预览 =====

  /**
   * 文本预览：最多读取前 128KB，超出时 truncated=true 并附带完整文件大小。
   * 不做 2MB 的 workspace.read 限制（那个限制是给常规面板的）；这里按文件管理页口径截断。
   */
  static readText(
    context: Parameters<typeof WorkFileService.workspaceRoot>[0],
    convId: string,
    rel: string,
    limit: number = PREVIEW_TEXT_MAX_BYTES
  ): WorkspaceManagerTextPreview {
    const root: string = WorkspaceManagerService.workspaceRoot(context, convId);
    const abs: string | null = WorkspaceManagerService.resolveInside(root, rel);
    if (abs === null || abs === path.resolve(root)) {
      throw new Error('路径不合法');
    }
    if (!fs.existsSync(abs)) {
      throw new Error('文件不存在或已被删除');
    }
    const stat: fs.Stats = fs.statSync(abs);
    if (stat.isDirectory()) {
      throw new Error('该路径是文件夹');
    }
    const cap: number = Math.max(1, Math.min(limit, stat.size));
    const truncated: boolean = stat.size > limit;
    let text: string = '';
    if (cap > 0) {
      const fd: number = fs.openSync(abs, 'r');
      try {
        const buf: Buffer = Buffer.alloc(cap);
        let readTotal = 0;
        while (readTotal < cap) {
          const n: number = fs.readSync(fd, buf, readTotal, cap - readTotal, readTotal);
          if (n <= 0) {
            break;
          }
          readTotal += n;
        }
        text = buf.subarray(0, readTotal).toString('utf8');
      } finally {
        fs.closeSync(fd);
      }
    }
    if (truncated && text.endsWith('\uFFFD')) {
      // 截断点正好落在多字节字符中间：去掉解码出的半个替换符，避免末尾出现「�」
      text = text.substring(0, text.length - 1);
    }
    return { text, truncated, size: stat.size, limit };
  }

  /** 图片等二进制预览（data URL），上限 16MB */
  static readBinary(
    context: Parameters<typeof WorkFileService.workspaceRoot>[0],
    convId: string,
    rel: string
  ): WorkspaceManagerBinaryPreview {
    const root: string = WorkspaceManagerService.workspaceRoot(context, convId);
    const abs: string | null = WorkspaceManagerService.resolveInside(root, rel);
    if (abs === null || abs === path.resolve(root)) {
      throw new Error('路径不合法');
    }
    if (!fs.existsSync(abs)) {
      throw new Error('文件不存在或已被删除');
    }
    const stat: fs.Stats = fs.statSync(abs);
    if (stat.isDirectory()) {
      throw new Error('该路径是文件夹');
    }
    if (stat.size > PREVIEW_BINARY_MAX_BYTES) {
      throw new Error('文件超过 16MB，请用外部程序打开');
    }
    const mimeType: string = WorkspaceManagerService.mimeTypeForFile(abs);
    const bytes: Buffer = fs.readFileSync(abs);
    return {
      dataUrl: 'data:' + mimeType + ';base64,' + bytes.toString('base64'),
      mimeType,
      size: stat.size
    };
  }

  // ===== 改名 / 删除 / 新建文件夹 =====
  // 直接委托 WorkFileService 的 8.0 helpers（编辑登记 FileObservation、文件树快照与 Office 全文缓存
  // 的失效在 WFS 内部完成）；返回空串=成功，非空=可直接展示的中文错误。

  static renameEntry(ctx: Parameters<typeof WorkFileService.renameEntry>[0], convId: string, rel: string, newName: string): string {
    return WorkFileService.renameEntry(ctx, convId, rel, newName);
  }

  static removeEntry(ctx: Parameters<typeof WorkFileService.removeEntry>[0], convId: string, rel: string): string {
    return WorkFileService.removeEntry(ctx, convId, rel);
  }

  static createFolderEntry(ctx: Parameters<typeof WorkFileService.createFolderEntry>[0], convId: string, parentRel: string, name: string): string {
    return WorkFileService.createFolderEntry(ctx, convId, parentRel, name);
  }

  // ===== 上传 =====

  /**
   * 把设备上已选好的文件导入会话工作区的指定目录（'' = 根目录）。
   * 走 WFS.savePickedFile：重名自动追加序号、文件树缓存失效与移动端同一口径。
   */
  static uploadPaths(
    ctx: Parameters<typeof WorkFileService.savePickedFile>[0],
    convId: string,
    parentRel: string,
    paths: string[]
  ): WorkspaceManagerUploadOutcome {
    const names: string[] = [];
    const failed: string[] = [];
    for (let i = 0; i < paths.length; i++) {
      const src: string = paths[i];
      const base: string = path.basename(src) || src;
      try {
        if (!fs.existsSync(src) || fs.statSync(src).isDirectory()) {
          failed.push(base);
          continue;
        }
        const stat: fs.Stats = fs.statSync(src);
        if (stat.size > Constants.WORK_UPLOAD_MAX_BYTES) {
          failed.push(base + '（超过 ' + Math.round(Constants.WORK_UPLOAD_MAX_BYTES / (1024 * 1024)) + 'MB 上限）');
          continue;
        }
        const buf: Buffer = fs.readFileSync(src);
        const buffer: ArrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
        const saved: string = WorkFileService.savePickedFile(ctx, convId, {
          name: base,
          uri: src,
          fileType: WorkspaceManagerService.mimeTypeForFile(base),
          size: stat.size,
          buffer
        }, parentRel);
        if (saved !== '') {
          names.push(saved);
        } else {
          failed.push(base);
        }
      } catch {
        failed.push(base);
      }
    }
    return { names, imported: names.length, failed };
  }

  // ===== 打包 / AIGC 分享副本 =====
  // 8.0 的 WFS helpers（workfile-core 已提供）：ZIP 取原始字节、文本类文件在 AIGC 开启时
  // 生成带显式标识的副本；文件夹/整个工作区打包保留子目录路径，超限时抛出中文错误。
  // 原文件一律不改；失败语义见 WorkFileService.zipWorkspacePath / makeAigcShareCopy。

  static zipWorkspacePath(
    context: Parameters<typeof WorkFileService.zipWorkspacePath>[0],
    convId: string,
    rel: string
  ): Uint8Array {
    return WorkFileService.zipWorkspacePath(context, convId, rel);
  }

  /**
   * 单文件分享/保存前取一份「带 AIGC 显式标识的临时副本」的绝对路径（原文件不变）。
   * 开关关闭、非文本类或文件不存在时的返回值以 WorkFileService.makeAigcShareCopy 为准：
   * 关闭/非文本类返回原文件绝对路径；路径非法或文件不存在返回空串。
   */
  static makeAigcShareCopy(
    context: Parameters<typeof WorkFileService.makeAigcShareCopy>[0],
    convId: string,
    rel: string
  ): string {
    return WorkFileService.makeAigcShareCopy(context, convId, rel);
  }
}
