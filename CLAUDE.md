# CLAUDE.md

## 文档维护

本仓库的开发与发布入口见 [docs/README.md](docs/README.md)。历史需求稿保留当时的设计和版本。桌面端功能变更时，在 `ollupi-docs` 同步更新对应的中英文应用案例与手册。新增或移除可独立查找的主题时，同时更新使用问题索引（`docs/zh/reference/features.md`、`docs/en/reference/features.md`）。

客户端候选事项维护在中英文路线图的 `#client-plans` 章节（`docs/zh/roadmap.md`、`docs/en/roadmap.md`）。文档写法见 `ollupi-docs/CLAUDE.md`。

## 设计

界面的设计准则在 `packages/ui/DESIGN.md`。改界面、加组件前先看它，token 只用 `packages/ui/src/theme.css` 里定义的。
