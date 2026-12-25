// Words used across the app: actions, and how times, durations and tool
// calls are worded.

export const en = {
  cancel: 'Cancel',
  save: 'Save',
  close: 'Close',
  returnToChat: 'Back to conversation',
  reading: 'Reading…',
  dismiss: 'Dismiss',
  edit: 'Edit',
  remove: 'Remove',
  reload: 'Reload',
  showAll: 'Show all',
  showLess: 'Show less',
  details: 'Details',
  retry: 'Try again',
  restartBackend: 'Reconnect',

  time: {
    now: 'just now',
    soon: 'in under a minute',
    ago: { minute: (n: number) => `${n}m`, hour: (n: number) => `${n}h`, day: (n: number) => `${n}d` },
    in: { minute: (n: number) => `in ${n}m`, hour: (n: number) => `in ${n}h`, day: (n: number) => `in ${n}d` },
    /** How long ago, where a row has little room: the sidebar's. */
    short: { minute: (n: number) => `${n}m`, hour: (n: number) => `${n}h`, day: (n: number) => `${n}d` },
    /** A clock time yesterday, as "Yesterday 14:32". */
    yesterday: (time: string) => `Yesterday ${time}`,
  },
  span: {
    ms: (n: number) => `${n}ms`,
    s: (s: string) => `${s}s`,
    m: (m: number, s: number) => `${m}m ${s}s`,
  },
  usage: {
    input: (n: string) => `${n} in`,
    cached: (n: string) => `${n} cached`,
    cacheWrite: (n: string) => `${n} written to cache`,
    output: (n: string) => `${n} out`,
  },
  tool: {
    plan: 'Updated the plan',
    question: 'Asked you',
    unnamed: 'tool',
  },
  newThread: 'New conversation',

  language: {
    system: (name: string) => `System (${name})`,
    names: { en: 'English', 'zh-CN': '简体中文' },
  },
  appearance: {
    theme: 'Theme',
    themes: {
      paper: { name: 'Paper and ink', description: 'Crisp pure white canvas with high-contrast obsidian ink.' },
      evergreen: { name: 'Evergreen', description: 'Clear pine-emerald controls over crisp white surfaces.' },
      stone: { name: 'Stone and moss', description: 'Quiet stone and moss green, for long working hours.' },
      dusk: { name: 'Dusk', description: 'A soft gradient from warm white to lavender.' },
      blueprint: { name: 'Blueprint', description: 'Warm stone, a white work surface and cobalt controls.' },
    },
    scheme: 'Light or dark',
    schemes: { system: 'System', light: 'Light', dark: 'Dark' },
  },
}

export const zh: typeof en = {
  cancel: '取消',
  save: '保存',
  close: '关闭',
  returnToChat: '返回对话',
  reading: '正在读取…',
  dismiss: '关闭',
  edit: '编辑',
  remove: '删除',
  reload: '刷新',
  showAll: '展开',
  showLess: '收起',
  details: '细节',
  retry: '重试',
  restartBackend: '重新连接',

  time: {
    now: '刚刚',
    soon: '一分钟内',
    ago: { minute: (n) => `${n} 分钟前`, hour: (n) => `${n} 小时前`, day: (n) => `${n} 天前` },
    in: { minute: (n) => `${n} 分钟后`, hour: (n) => `${n} 小时后`, day: (n) => `${n} 天后` },
    short: { minute: (n) => `${n}分钟`, hour: (n) => `${n}小时`, day: (n) => `${n}天` },
    yesterday: (time) => `昨天 ${time}`,
  },
  span: {
    ms: (n) => `${n} 毫秒`,
    s: (s) => `${s} 秒`,
    m: (m, s) => `${m} 分 ${s} 秒`,
  },
  usage: {
    input: (n) => `输入 ${n}`,
    cached: (n) => `缓存 ${n}`,
    cacheWrite: (n) => `写入缓存 ${n}`,
    output: (n) => `输出 ${n}`,
  },
  tool: {
    plan: '更新了计划',
    question: '向你提问',
    unnamed: '工具',
  },
  newThread: '新会话',

  language: {
    system: (name) => `跟随系统（${name}）`,
    names: { en: 'English', 'zh-CN': '简体中文' },
  },
  appearance: {
    theme: '主题',
    themes: {
      paper: { name: '纯白曜石', description: '纯粹干净的白底与锐利曜石黑，去灰通透。' },
      evergreen: { name: '松针翡翠', description: '清透翠绿与纯粹白底，鲜明护眼不灰蒙。' },
      stone: { name: '石与苔', description: '安静的石色和苔绿，适合长时间干活。' },
      dusk: { name: '暮色', description: '暖白渐入淡紫，夜间转为深靛色。' },
      blueprint: { name: '蓝图', description: '暖灰底色、清晰的工作面和钴蓝色操作按钮。' },
    },
    scheme: '明暗',
    schemes: { system: '跟随系统', light: '浅色', dark: '深色' },
  },
}
