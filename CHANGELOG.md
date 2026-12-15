# Changelog

## 0.2.0 — 2026-12-16 · source candidate / 本地候选

- Added Studio: private profiles, Markdown rendering, title choices, generated or supplied covers, inline cards, preview and content-addressed snapshots.
- Added a built-in Official Account client for drafts, explicit asynchronous publication, readback, daily article analytics and a local recommendation ledger.
- Added guarded native handoffs, an offline demonstration, failure-path tests and field notes. Fixed a Markdown metadata false positive in the offline link checker.
- Fixed draft readback for an observed WeChat inline PNG rewrite. Added guarded, exact-ID draft deletion with a second readback. One live service-account draft was created, verified and deleted on macOS. Studio publication and stats remain simulated only; no mass messaging. Other platforms and Windows/Linux were not verified this round.
- 新增人设排版、封面与正文图卡、快照预览、内置公众号接口、逐篇统计和选题比较。修复草稿正文 PNG 转换误判，新增按原 ID 删除及删后回读。macOS 服务号单篇草稿已实测建稿、核对和删除；发表链和统计仅模拟，未实现群发，其他平台及 Windows/Linux 本轮未验。见[双语发布说明 / Release notes](docs/RELEASE-0.2.0.md)。
- 新稿使用独立的 studio 子命令，默认离线。新增 sharp、yaml，需按新锁文件安装并保留平台可选依赖。0.1 原生包和账本不自动转换，见 [升级指南](docs/MAINTENANCE.md)。本条不表示已发布 npm 包、GitHub Release 或完成平台实发。

## 0.1.0

Original account-bound native publisher, read-only probes, isolated simulation, external WeChat adapter and offline contract checks. [Historical release](https://github.com/mhl88510/maxiaojian-publish/releases/tag/v0.1.0).
