# Prism 协作约定

- 接手前查看 `git status --short --branch`、`git worktree list` 和近期提交。正在使用的主工作区负责运行桌面版 Prism。
- 多个 Agent 并行时，各自从 `main` 建任务分支和独立 worktree，例如 `git worktree add -b agent/codex-任务名 ../prism-codex-任务名 main`。进入其他 Agent 的 worktree 前先协调。
- 每个提交只包含相关改动。提交前检查差异，并通过实际入口验证功能。交接时说明分支、提交哈希、验收结果和待处理事项。
- 本机资料库、日历数据、对话记录、账号凭据和 API Key 留在 Git 工作树之外。
