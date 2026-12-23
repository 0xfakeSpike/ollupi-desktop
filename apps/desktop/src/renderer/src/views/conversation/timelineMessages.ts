import { useLocale } from '../../i18n'

const en = {
  showInstructions: 'View instructions',
  hideInstructions: 'Hide instructions',
  repeated: (count: number) => `${count} consecutive runs with identical results`,
  decline: 'Decline',
  allowOnce: 'Allow once',
  morePermissions: 'More permission options',
  editsOne: 'Only this file will change.',
  fullAccess: 'This command can access all files and network resources available to the executing account without the usual restrictions.',
  expandDiff: (lines: number) => `Show all changes (${lines} more lines)`,
  confirm: 'Confirm full access',
  confirmAlways: 'Always grant full access',
}

const zh: typeof en = {
  showInstructions: '查看指令',
  hideInstructions: '收起指令',
  repeated: (count) => `连续 ${count} 次结果相同`,
  decline: '拒绝',
  allowOnce: '允许一次',
  morePermissions: '更多权限选项',
  editsOne: '只修改这一个文件。',
  fullAccess: '这条命令将不受通常的限制，可访问执行账号能访问的所有文件和网络资源。',
  expandDiff: (lines) => `查看完整差异（还有 ${lines} 行）`,
  confirm: '确认允许完全访问',
  confirmAlways: '始终允许完全访问',
}

export function useTimelineMessages(): typeof en {
  return useLocale((state) => state.locale === 'zh-CN' ? zh : en)
}
