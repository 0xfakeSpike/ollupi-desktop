<h1><img alt="Ollupi" src="assets/brand/logo.svg" width="220"></h1>

**Ollupi Desktop** is the macOS client for the [Ollupi agent runtime](https://github.com/0xfakeSpike/ollupi). Run a self-contained local engine on your Mac, or connect to a remote server — with workspaces, approvals, built-in browser, terminal, files, and scheduled tasks in one Dusk-themed Electron app.

[Download latest](https://github.com/ollupi/ollupi-desktop/releases/latest) · [中文使用指南](https://0xfakespike.github.io/ollupi-docs/zh/app/desktop) · [English guide](https://0xfakespike.github.io/ollupi-docs/app/desktop) · [Developer docs](docs/README.md)

## Quick start

Requires **Apple Silicon** and **macOS 12+**, plus an API key for your preferred model provider.

1. Download the latest `arm64` DMG from [Releases](https://github.com/ollupi/ollupi-desktop/releases/latest) and drag **Ollupi** into `/Applications`. The app is not Apple-notarized; if blocked on first launch, verify the source and allow it in **System Settings → Privacy & Security**.
2. Click **在这台 Mac 上开始** to start the bundled Ollupi engine and Mac Sandbox (no Go install required), or connect to an existing deployment via **选择服务器 → 添加服务器**.
3. Open **模型 → 添加提供方**, add your API key, select models, and save.
4. Click **添加工作区 → 本地文件夹** (or **GitHub 仓库**) and start a conversation (**⌘N**).

New local identities include **60 offline starter skills** distributed across the main agent and explore/general/review subagents. Manage, edit, import, or remove them anytime under **能力 → 技能**.

## Key workflows

| Task | How |
| --- | --- |
| Search & jump to messages | **⌘K** |
| Steer or queue while running | **Enter** steers the current turn; **⌥Enter** queues the next turn |
| Review approvals & questions | Always pinned and visible; reasoning and process streams collapse into one line by default |
| Coordinate across projects | Open **Super Agent** in the sidebar |
| Run on a schedule | Create a recurring task under **定时任务** |
| Manage permissions | Choose approval policy per session; inspect full-access requests before approving |
| Check updates | **设置 → 通用** |

## Local vs remote execution

- Closing the window keeps the app running in the background while your Mac stays awake. Quitting (**⌘Q**) or switching to a remote server stops the Desktop-managed local engine.
- For always-on runs with your laptop closed, connect to a [remote server](docs/remote-mac-mini.md) with its own sandbox runner.
- Local engine data defaults to `~/.ollupi`. Sessions and attachments live on the server; working files live in the execution environment; browser data and server profiles stay on the client.

## License

[MIT](LICENSE) · [Go runtime](https://github.com/0xfakeSpike/ollupi) · [iOS app](https://github.com/ollupi/ollupi-ios)
