# Changelog

## 0.2.0 — 2026-12-15 · source candidate / 本地候选

- Added Studio: private profiles, Markdown rendering, title choices, generated or supplied covers, inline cards, preview and content-addressed snapshots.
- Added a built-in Official Account client for drafts, explicit asynchronous publication, readback, daily article analytics and a local recommendation ledger.
- Added guarded native handoffs, an offline demonstration, failure-path tests and field notes. Fixed a Markdown metadata false positive in the offline link checker.
- 新稿使用独立的 studio 子命令，默认离线。新增 sharp、yaml，需按新锁文件安装并保留平台可选依赖。0.1 原生包和账本不自动转换，见 [升级指南](docs/MAINTENANCE.md)。本条不表示已发布 npm 包、GitHub Release 或完成平台实发。

## 0.1.0

Original account-bound native publisher, read-only probes, isolated simulation, external WeChat adapter and offline contract checks. [Historical release](https://github.com/mhl88510/maxiaojian-publish/releases/tag/v0.1.0).
