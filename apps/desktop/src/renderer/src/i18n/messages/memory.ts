// The memory screen: scopes, entries and the learning and use switches.

import type { FailureCode } from '@ollupi/protocol'

export const en = {
  screen: {
    loading: 'Loading memories…',
    title: 'Memory',
    manage: 'Memory settings',
    disabled: 'Memory is off',
    notLearning: 'Learning is off',
    review: 'Review all memories',
    reviewing: (n: number) => `Review in progress · ${n} batches left`,
    retired: (n: number) => `Retired in the latest review · ${n}`,
    history: (n: number) => `Retired memories in this scope (${n})`,
    restore: 'Restore and protect',
    reviewHint: 'The learning model checks for duplicates and outdated information within each scope. You can restore retired entries.',
    scope: 'Scope',
    // A tab's name: the page is the profile's already.
    global: 'All conversations',
    emptyHere: 'Nothing remembered in this scope',
    emptyHereHint:
      'Memories are kept for all conversations in this profile, for conversations outside workspaces, or per workspace; other scopes have some. Choose a different scope.',
    emptyYet: 'Nothing remembered yet',
    emptyYetHint: 'Memories are distilled from finished turns once a model to learn with is chosen.',
    search: 'Search memories',
    noMatch: 'No memory here matches.',
  },
  status: {
    active: (n: number) => (n === 1 ? '1 memory' : `${n} memories`),
    pending: (n: number) => (n === 1 ? '1 turn to learn from' : `${n} turns to learn from`),
    /** What went wrong while learning, by the code ollupi gives the failure;
     * said of no time, as both the current failure and a skip use it. */
    failure: {
      model_request: 'the model could not be reached',
      invalid_response: "the model's reply could not be used",
      evidence: 'the conversation could not be read',
      storage: 'memories could not be saved',
    } satisfies Record<FailureCode, string>,
    retryAt: (reason: string, time: string, n: number) => `The last try did not work: ${reason}. It tries again at ${time} (try ${n}).`,
    retrySoon: (reason: string) => `The last try did not work: ${reason}. It tries again shortly.`,
    skipped: (n: number) => (n === 1 ? '1 entry could not be learned from and was skipped' : `${n} entries could not be learned from and were skipped`),
    /** The same count, with when the last was: the summary shown while it is
     * still learning's latest outcome, so it cannot read as happening now. */
    skippedAt: (n: number, when: string) =>
      `${n === 1 ? '1 entry' : `${n} entries`} could not be learned from (last: ${when})`,
    skipIn: 'In',
    someConversation: 'a conversation',
    skipReason: (reason: string) => `Why: ${reason}`,
  },
  entry: {
    /** Display names of the kinds ollupi gives memories. */
    kinds: { preference: 'preference', decision: 'decision', procedure: 'procedure', fact: 'fact' },
    editedByYou: 'Edited by you',
    more: 'Show all',
    less: 'Show less',
    toGlobal: 'Move to all conversations in this profile',
    toGlobalHint: 'Every conversation of this profile will use it; you can move it back',
    backTo: (place: string) => `Move back to ${place}`,
    /** What moving back means, by where the memory came from. */
    backToGeneralHint: 'Only conversations outside any workspace will use it',
    backToWorkspaceHint: (workspace: string) => `Only conversations in ${workspace} will use it`,
    from: (place: string) => `from ${place}`,
    forget: 'Forget',
    forgetConfirm: 'Forget this memory?',
  },
  settings: {
    learn: 'Learn from conversations',
    learnHint: 'After each finished turn, a model distills what is worth remembering. Off, nothing new is learned, including from the turns that end meanwhile; the memories kept are still used.',
    model: 'Model',
    modelHint: 'Learning uses its tokens.',
    modelNeeded: 'Choose a model; until then nothing new is learned.',
    chooseModel: 'Choose a model',
    use: 'Memory',
    useHint: 'Each conversation starts with the memories that fit in its context, and the agent can search the rest. Off, conversations neither use memories nor teach new ones.',
  },
}

export const zh: typeof en = {
  screen: {
    loading: '正在加载记忆…',
    title: '记忆',
    manage: '记忆设置',
    disabled: '记忆已关闭',
    notLearning: '已暂停学习',
    review: '整理全部记忆',
    reviewing: (n) => `整理中 · 还剩 ${n} 批`,
    retired: (n) => `本次整理已撤下 ${n} 条`,
    history: (n) => `此范围已撤下的记忆（${n}）`,
    restore: '恢复并保护',
    reviewHint: '学习模型会在各个范围内分别检查重复和过时的记忆。已撤下的条目可以恢复。',
    scope: '范围',
    global: '所有会话',
    emptyHere: '这个范围里还没有记忆',
    emptyHereHint: '记忆按此身份的所有会话、工作区之外的会话或各个工作区分别保存；可以切换范围查看其他记忆。',
    emptyYet: '还没有记忆',
    emptyYetHint: '在「记忆设置」里开启学习并选择模型，Ollupi 就能从对话中记住你的偏好。',
    search: '搜索记忆',
    noMatch: '这里没有匹配的记忆。',
  },
  status: {
    active: (n) => `共 ${n} 条记忆`,
    pending: (n) => `${n} 轮待学习`,
    failure: {
      model_request: '请求模型失败',
      invalid_response: '模型的回复没法用',
      evidence: '读取对话内容出错',
      storage: '保存记忆出错',
    },
    retryAt: (reason, time, n) => `上次整理没成功：${reason}。${time} 会再试（第 ${n} 次）。`,
    retrySoon: (reason) => `上次整理没成功：${reason}。稍后会再试。`,
    skipped: (n) => `有 ${n} 条内容未能整理成记忆，已跳过`,
    skippedAt: (n, when) => `有 ${n} 条内容未能整理成记忆（最近一次：${when}）`,
    skipIn: '来自对话',
    someConversation: '一个对话',
    skipReason: (reason) => `原因：${reason}`,
  },
  entry: {
    kinds: { preference: '偏好', decision: '决定', procedure: '流程', fact: '事实' },
    editedByYou: '你改过',
    more: '展开',
    less: '收起',
    toGlobal: '移到此身份的所有会话',
    toGlobalHint: '此身份的所有会话都会用到这条记忆，之后可以移回来',
    backTo: (place) => `移回${place}`,
    backToGeneralHint: '只在不属于任何工作区的会话里使用',
    backToWorkspaceHint: (workspace) => `只在「${workspace}」的会话里使用`,
    from: (place) => `来自 ${place}`,
    forget: '遗忘',
    forgetConfirm: '遗忘这条记忆？',
  },
  settings: {
    learn: '从会话中学习',
    learnHint: '每轮结束后，由模型提炼值得记住的内容。关闭后不再学新的，关闭期间结束的会话之后也不会补学；已有的记忆照样使用。',
    model: '模型',
    modelHint: '学习消耗这个模型的 token。',
    modelNeeded: '选一个模型；选好之前不会学新的。',
    chooseModel: '选一个模型',
    use: '记忆',
    useHint: '每个会话开始时会带上其上下文能容纳的记忆，其余的由 agent 按需搜索。关闭后，会话既不使用记忆，也不再学习新的。',
  },
}
