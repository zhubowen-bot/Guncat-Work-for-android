// ReleaseNotes: 设置 →「更新日志」页面的固定顺序索引。
//
// 数组顺序就是界面从上到下的顺序，禁止按文件名、版本号或日期自动排序。
// 发布说明来自随包 resources/releases/；当前应用版本与历史清单没有强对应关系，
// 这里保留全部 Android 正式版发布说明（以本仓库 CHANGELOG.md 为准）。
// 每次 CHANGELOG.md 或 resources/releases/ 增删改后，先同步 resources/releases/，
// 再手工维护本清单。
export class ReleaseNoteItem {
  file: string = '';
  title: string = '';

  constructor(file: string, title: string) {
    this.file = file;
    this.title = title;
  }
}

export const RELEASE_NOTES: ReleaseNoteItem[] = [
  new ReleaseNoteItem('releases/v8.0.0.md', 'Version 8.0.0'),
  new ReleaseNoteItem('releases/v7.3.0.md', 'Version 7.3.0'),
  new ReleaseNoteItem('releases/v7.2.0.md', 'Version 7.2.0'),
  new ReleaseNoteItem('releases/v7.1.0.md', 'Version 7.1.0'),
  new ReleaseNoteItem('releases/v7.0.0.md', 'Version 7.0.0')
];
