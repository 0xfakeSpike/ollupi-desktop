<h1><img alt="Ollupi" src="assets/brand/logo.svg" width="240"></h1>

Ollupi Desktop 是基于 [Ollupi 云端 Agent 运行时](https://github.com/0xfakeSpike/ollupi) 构建的 macOS 应用。它可以启动一套本机服务，也可以连接独立部署。你可以让它整理一份会议记录、检查几个项目的发布说明，或每周回到同一会话更新进展。用你自己的模型服务，文件可以留在这台 Mac，也可以放在远端执行环境。

[下载正式版](https://github.com/ollupi/ollupi-desktop/releases/latest) · [中文使用指南](https://0xfakespike.github.io/ollupi-docs/zh/app/desktop) · [English guide](https://0xfakespike.github.io/ollupi-docs/app/desktop) · [开发与发布](docs/README.md)

## 第一次使用

需要 Apple 芯片、macOS 12 或更新，以及模型服务的 API 密钥。

1. 下载 arm64 DMG，把 Ollupi 拖进「应用程序」，从那里打开。应用未经 Apple 公证。若被拦截，先核实来源，再到 **系统设置 → 隐私与安全性** 选择「仍要打开」。
2. 点 **在这台 Mac 上开始**。应用会启动随包的 Ollupi 和 Mac Sandbox，无需安装 Go。已有服务时用 **选择服务器 → 添加服务器**。
3. 在 **模型 → 添加提供方** 填入密钥，勾选模型并保存。密钥由当前服务器保存，模型列表由该部署的身份共用。
4. 准备一个只含测试文本的文件夹，点 **添加工作区 → 本地文件夹**。点项目旁的 **＋**，检查模型和文件夹，审批策略选 **什么都先问我**。

试着发送下面的要求，然后在 **文件** 面板对照原文。默认策略允许直接修改项目内文件，重要资料请先备份。

> 只读当前目录的文本文件，提取待办、负责人和期限。每项附文件名和原句，没有明确日期就写“未定”。不要改文件或访问网络。

### 新身份的技能

从 Desktop 0.8.79 开始，本机服务离线为新身份安装 [60 项技能](https://github.com/0xfakeSpike/ollupi/blob/v0.35.53/internal/starters/README.md)。主代理可使用全部技能，探索、通用、验收子代理分别分配 13、26、9 项。目录按角色展示，正文和资源按需加载。脚本依赖和外部服务需要另行配置。

升级会保留已有身份的技能和分配。可在「能力 → 技能」查看、编辑、导入或删除。连接远端时以服务器配置为准。

## 下一件事从哪里开始

| 想做什么 | 入口和结果 |
|---|---|
| 接着处理一件事 | ⌘K 搜索原消息。运行中按 Enter 插话，⌥Enter 排下一轮 |
| 新开会话 | 点 **新对话**（⌘N），在输入框下方选择或添加工作区 |
| 横跨几个项目 | 点侧栏的 [Super Agent](https://0xfakespike.github.io/ollupi-docs/zh/app/delegate)。从待办进入目标会话验收 |
| 用 GitHub 仓库 | **添加工作区 → GitHub 仓库**，输入 HTTPS 或 SSH 地址。每个环境单独检出，本地文件夹则在原目录工作 |
| 让它按时复查 | 先在目标会话试跑，再建[定时任务](https://0xfakespike.github.io/ollupi-docs/zh/app/automation)。先试一次，再设置重复 |
| 控制它能做什么 | [查看审批范围](https://0xfakespike.github.io/ollupi-docs/zh/app/permissions)。收到完全访问请求时，核对命令和执行机器 |
| 任务没动静 | 先看侧栏「等你」和会话里的审批、问题或报错，再查[故障排查](https://0xfakespike.github.io/ollupi-docs/zh/app/troubleshooting) |

## 关掉窗口后还会工作吗？

只关窗口，应用继续运行。Mac 需要保持唤醒。⌘Q 或切到远端会停止 Desktop 管理的本机服务。要在笔记本合盖后继续，使用[独立服务器](docs/remote-mac-mini.md)和它自己的沙箱。内置浏览器仍在连接的 Desktop 上，需要浏览器的步骤依赖这台设备在线。

本机服务默认使用 `~/.ollupi`。会话和附件跟随服务器，工作文件跟随执行环境，浏览器数据和服务器列表留在客户端。迁移前看[数据与备份](https://0xfakespike.github.io/ollupi-docs/zh/app/config)。升级可在 **设置 → 通用** 检查更新。

[Go 运行时](https://github.com/0xfakeSpike/ollupi) · [MIT](LICENSE)
