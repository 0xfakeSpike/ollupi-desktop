export const en = {
  add: {
    title: 'Add workspace',
    description: 'Enter a GitHub repository. Ollupi checks it out the first time the workspace is used in each environment.',
    githubRepository: 'GitHub repository',
    add: 'Add workspace',
    linkRepository: 'Link repository',
  },
  browser: {
    path: 'Folder',
    up: 'Up one folder',
    newFolder: 'New folder',
    folderName: 'Folder name',
    make: 'Make',
    empty: 'No folders in here.',
    loading: 'Reading the folders',
    unreadable: 'This folder cannot be read.',
  },
}

export const zh: typeof en = {
  add: {
    title: '添加工作区',
    description: '填写 GitHub 仓库链接。Ollupi 会在每个环境首次使用这个工作区时检出仓库。',
    githubRepository: 'GitHub 仓库链接',
    add: '添加工作区',
    linkRepository: '关联仓库',
  },
  browser: {
    path: '文件夹',
    up: '上一级',
    newFolder: '新建文件夹',
    folderName: '文件夹名',
    make: '新建',
    empty: '这里没有文件夹。',
    loading: '正在读取文件夹',
    unreadable: '读不了这个文件夹。',
  },
}
