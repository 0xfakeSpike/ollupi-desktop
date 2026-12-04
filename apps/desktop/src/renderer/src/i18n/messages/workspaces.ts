export const en = {
  add: {
    title: 'Add workspace',
    description: 'Enter a GitHub repository. Ollupi checks it out the first time the workspace is used in each environment.',
    source: 'Workspace source',
    repository: 'GitHub repository',
    githubRepository: 'GitHub repository URL',
    localFolder: 'Local folder',
    chooseFolder: 'Choose folder…',
    localHint: 'This workspace can only run in This Computer.',
    localUnavailable: 'Connect to the server started by Desktop on this Mac to add a local folder.',
    add: 'Add workspace',
    linkRepository: 'Link repository',
  },
}

export const zh: typeof en = {
  add: {
    title: '添加工作区',
    description: '填写 GitHub 仓库链接。Ollupi 会在每个环境首次使用这个工作区时检出仓库。',
    source: '工作区来源',
    repository: 'GitHub 仓库',
    githubRepository: 'GitHub 仓库链接',
    localFolder: '本地文件夹',
    chooseFolder: '选择文件夹…',
    localHint: '此工作区只能在 This Computer 环境中运行。',
    localUnavailable: '请连接 Desktop 在这台 Mac 上启动的本机服务，然后添加本地文件夹。',
    add: '添加工作区',
    linkRepository: '关联仓库',
  },
}
