# Desktop 文档地图

使用桌面端请从[第一个任务](../README.md)开始。这里记录维护 Electron 客户端、调试网关连接和发版时需要跨仓库核对的内容。

界面结构和交互场景见[专注界面设计](focus-design.md)，颜色和组件规范见[设计准则](../packages/ui/DESIGN.md)。

## 先确定问题在哪一层

| 现象 | 查看 | 验证 |
|---|---|---|
| 本机启动失败 | [本机启动器](../apps/desktop/src/main/localServer.ts) | 先看 `~/Library/Logs/Ollupi/local-server.log`。默认 59191 的 runner 通过带 token 的健康检查后，才启动 59188 的引擎 |
| 外部连接失败 | [远端 Mac mini](remote-mac-mini.md) · [后端选择](../apps/desktop/src/main/backend/) | 核对地址、Host、Origin、Access 和网关 token 所属层级 |
| 切到另一项目后文件不同 | [工作区](../apps/desktop/src/renderer/src/domains/workspaces.ts) | 对照服务器、身份、工作区、会话环境和解析路径。本地文件夹直接改原件 |
| 发送时断线或重复 | [会话提交](../apps/desktop/src/renderer/src/domains/conversation.ts) · [网关连接](../apps/desktop/src/renderer/src/gateway/session.ts) | 首消息用会话 UUID，后续用请求键。连接关闭或超时后，只在相同后端且协议匹配时自动重试一次 |
| 正在加载却像空会话 | [会话列表](../apps/desktop/src/renderer/src/domains/threads.ts) · [时间线](../packages/core/src/timeline.ts) | 重连期间保留已读内容，用恢复页与事件序号校准。切换后端不能混用旧数据 |
| 附件预览失败 | [附件读取](../apps/desktop/src/renderer/src/domains/attachments.ts) | 检查上传、服务端附件和预览三个阶段。缓存超过 64 MiB 或 256 项会尝试清理无人使用的条目 |

## 开发与验证

在 Desktop 仓库根目录运行。使用项目指定的 pnpm，`OLLUPI_DIR` 设为引擎检出的绝对路径，避免子包从自己的目录解析相对路径。

```bash
export OLLUPI_DIR="$(cd ../ollupi && pwd)"
pnpm install --frozen-lockfile
pnpm protocol:check
pnpm typecheck
pnpm test
```

协议变更时先核对引擎的 `gateway/protocol.schema.json`，再用 `pnpm protocol:generate` 更新生成物。涉及交互时检查[录制脚本](../packages/protocol/scripts/record-session.mjs)和契约测试。运行本机服务前还需检出匹配的 [Mac runner](https://github.com/ollupi/ollupi-sandbox-macos)，指定 `OLLUPI_MAC_RUNNER_DIR` 后运行 `pnpm engine:release`。用 `pnpm dev` 启动开发界面。

## 版本与设计

- [发布步骤和更新渠道](releases.md)负责当前打包流程。逐次版本以 [Releases](https://github.com/0xfakeSpike/ollupi-desktop/releases) 的实际产物和说明为准。
- [产品定位](../apps/desktop/PRODUCT.md)和[界面规范](../packages/ui/DESIGN.md)指导设计。[双语文档站](https://github.com/0xfakeSpike/ollupi-docs)记录用户能用到的行为。
- 以下保留需求与迁移背景，查现行流程请回到上面的入口。[多身份](multi-user-design.md) · [早期发版记录](multi-user-release.md) · [跨环境工作区](workspace-environment-design.md) · [中枢待办](hub-todo-requirements.md) · [投入时长](timing-requirements.md)
