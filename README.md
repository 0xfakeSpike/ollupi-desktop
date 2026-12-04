<h1>
  <img alt="Ollupi" src="assets/brand/logo.svg" width="240">
</h1>

[ollupi](https://github.com/0xfakeSpike/ollupi) 的 macOS 桌面端。所有会话、子 agent 和定时任务共享一个会话池（为什么要池子，见[agent 需要一个池子](https://0xfakespike.github.io/ollupi-docs/zh/intro/why)），可以同时开很多个会话：同时在跑的默认最多 32 个，多出来的排队；等你审批或回答的会话让出槽位；耗时长的命令可以转到后台的工具池里跑（同时最多 4 个），也不占会话的槽位。会话跑在 ollupi 服务器上，状态存在服务器的库里，重启后接着跑。

## 安装

需要 macOS 12 或更新。从 [Releases](https://github.com/0xfakeSpike/ollupi-desktop/releases/latest) 下载 `arm64.dmg`（仅支持 Apple 芯片），打开后把 Ollupi 拖进"应用程序"。

应用未经 Apple 公证，第一次打开会被拦下：到 **系统设置 → 隐私与安全性** 底部点"仍要打开"，或者执行：

```bash
xattr -dr com.apple.quarantine /Applications/Ollupi.app
```

应用包含 Ollupi 和 Mac Sandbox 两个独立服务。点 **在这台 Mac 上开始**，Desktop 先在 `127.0.0.1:59191` 启动并验证 Sandbox，再启动 `127.0.0.1:59188` 上的 Ollupi，并通过网关连接。无需安装 Go 或手填本机地址和 token。退出应用、移除本机服务或切到远端服务器时，两个本机进程一起停止。连接远端请用 **选择服务器 → 添加服务器**，填地址和 `<secret>.<profile>`。

本机数据保存在 `~/.ollupi`：用户数据在 `data/store.sqlite`，模型目录与 Sandbox 连接在 `data/deployment.sqlite`。Desktop 启动的 Mac Sandbox 默认以 `~/.ollupi/users` 为基目录，支持 GitHub 仓库检出、文件与命令、Git 和交互式终端；它拒绝读取 Ollupi 的 `data` 目录。可在 **设置 → 环境 → 添加环境 → Sandbox 服务配置** 修改本机 Sandbox 的端口、token 和基目录，保存后下次启动本机 Ollupi 生效。如果需要服务器在退出 Desktop 后常驻，请单独部署 Ollupi 和至少一个外部 Sandbox，再把 Ollupi 的地址添加到 Desktop。

之后不用再手动下载：有新版本时侧边栏会提示，点 **下载并安装**，下载完点 **立即重启**（或者下次退出时自动装上）。也可以在 **设置 → 通用 → 更新** 里手动检查。
自动检查只看正式版。测试版要手动装：从 [Releases](https://github.com/0xfakeSpike/ollupi-desktop/releases) 下载标了 Pre-release 的那一版；从 0.8.17-beta.1 起，**设置 → 通用 → 更新** 里的「检查更新」也会列出它们（发版规则见 [docs/releases.md](docs/releases.md)）。

## 使用

1. **配置模型**：打开侧边栏的 **模型**，点 **添加提供方**，选 API 类型（OpenAI 兼容、Anthropic 或 Gemini），填名称、Base URL 和 API 密钥，勾选模型并填上下文和输出上限，点 **保存**，正在跑的会话不受影响。模型是所有身份共用的；每个身份用星标选自己新会话默认的模型，在 **记忆** 里选自己学记忆的模型。
2. **添加项目并开始会话**：在 **添加工作区** 选择 **GitHub 仓库** 或 **本地文件夹**。仓库接受 SSH 或 HTTPS 地址，各环境首次使用时检出。本地文件夹直接使用选中的目录，只能在 **This Computer** 环境运行。再点 **新会话**，选好工作区、环境和模型后输入任务，可以粘贴或拖入图片和文件。一轮还在跑时可以 **插话** 或 **排队**。会话可以在侧边栏重命名、归档和删除，⌘K 搜索会话、消息、定时任务和记忆。
3. **审批**：agent 要做需要确认的操作时，选 **可以**、**这件事里都可以** 或 **先不要**；同类操作不想再被问，点 **看细节** 里的 **以后在「工作区名」里都可以**。审批策略分 **什么都先问我**（严格）、**要紧的先问我**（适中）、**放手去做**（宽松），在 **工作区设置 → 权限** 或会话右上角的 **会话权限** 里改。命令默认在 macOS 沙箱里跑。

会话右上角每个面板一个按钮：**浏览器**（agent 和你共用的内置浏览器，每个会话一个标签页）、**文件**、**环境**（工作区里未提交的 git 改动，可以暂存、丢弃和提交）、**终端**（你自己的 shell，在工作区目录打开）、**任务**（agent 当前的计划）和 **上下文**（它现在记着多少内容），最后一个是把会话导出成 Markdown 或 JSON。应用不在前台时，需要审批、需要回答或一轮结束会发系统通知。关掉窗口只是把它藏起来，会话照常运行和提醒，点 Dock 图标就回来；要退出用 ⌘Q。

此外还有 **定时任务**（到点向会话发一条消息）、**记忆**（从会话中学习，在会话中使用），以及 **能力** 里的技能、MCP 服务器和工具列表。

服务器可以是这台 Mac 上的 `ollupi serve`，也可以是别的机器上的（比如常开在家里的 Mac mini），在 **设置 → 服务器** 里添加、切换和移除，步骤见 [docs/remote-mac-mini.md](docs/remote-mac-mini.md)。不管连的是哪台，内置浏览器都在这台 Mac 上：应用连上服务器时把浏览器声明成这台设备的工具，agent 调用时由应用在这里执行。

数据都在服务器的 home 里（默认 `~/.ollupi`）。连不上服务器时，界面会说明原因，也可以在那里换一个服务器。

## 文档

使用指南、实现说明、功能清单和待办都在[文档站](https://0xfakespike.github.io/ollupi-docs/zh/)。

## 许可

[MIT](LICENSE)
