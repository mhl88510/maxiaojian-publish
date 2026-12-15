# 0.2.0 · Studio / 图文工作室

2026-12-16 · v0.2.0 已发布 / Released · [Changelog](../CHANGELOG.md) · [操作手册](STUDIO.md)

## 从 0.1 到 0.2

0.1 的原生包、账号绑定和外部微信适配器继续服务旧任务。0.2 新增独立的 `studio` 入口：新稿可以从 Markdown 开始，不必先准备旧版发布包，也不需要接入外部微信脚本。

- **先看稿再联网。** 为不同账号配置受众、口吻和版式，选择标题，生成封面与正文图卡或使用自己的图片。构建后预览，后续操作使用同一份带文件指纹的快照。
- **草稿和发表分开。** 分页查重、上传、建稿、按 ID 回读。适配实测的微信正文 PNG 展示地址转换，不忽略换图或图序变化。新增 `delete-draft`：只删本账本直接创建、核对通过且未提交的原稿；删除后再查，保留素材。
- **按作品复盘。** 支持异步发表状态查询、按统计日取阅读和分享人数、导入独立历史数据，以及按同账号、同来源、同稿龄比较选题。原生交接包不代表已发表。

**验证范围。** macOS 上用一个服务号、一篇含封面和正文图卡的测试稿实测。首次回读因图片地址转换未匹配，修复后以原 ID 核对通过，未重复建稿。删除返回 0，随后同 ID 查询返回 40007。已发列表只读查重，不是发表测试。Studio 的 freepublish 提交、状态与正式文章回读以及 stats 统计仅模拟验证；未实现群发。其他平台实发、Windows、Linux、其他账号及图片变体未在本轮验证。

**升级。** 备份原目录和账本，按新锁文件安装 sharp、yaml 及平台可选依赖。新建独立工作区，不自动迁移 0.1 任务，不重投旧稿。见[升级指南](MAINTENANCE.md)。v0.2.0 已打标签并发布 GitHub Release；未上架 npm。

## What changed since 0.1

Keep the 0.1 native packages, account bindings and external WeChat adapter for existing jobs. The new `studio` command starts from Markdown and includes its own Official Account client.

- **Preview offline.** Choose a profile, title and layout. Generate covers and inline cards or supply images. Review the preview and reuse the same fingerprinted snapshot for subsequent actions.
- **Separate drafts from publication.** Check paginated inventories, upload assets, create one draft and read it back by ID. Draft matching recognizes one observed PNG URL transformation without ignoring image identity or order. The new `delete-draft` command checks the original, verified, unsubmitted draft against its local creation record and reads it back after deletion. Uploaded media remain in place.
- **Compare like with like.** Track asynchronous publication, collect article-level daily readers and sharers, or import historical observations separately. Compare topics within the same account, source and article age. Native export is a handoff, not publication.

**Verification.** One live service account on macOS, one draft with a cover and an inline card. The initial image mismatch was fixed and verified against the original ID without another upload or draft. Deletion returned 0; the same ID then returned 40007. Published inventory was read only for collision checks. Studio's freepublish submission, status and article readback, and stats were tested only with simulated HTTP. No mass messaging implementation. Other platforms, Windows, Linux, other accounts and image variants were not verified in this round.

**Upgrade.** Back up the existing workspace and ledger. Reinstall from the lockfile, including sharp, yaml and optional platform dependencies. Start a separate workspace; do not replay 0.1 jobs. See [Maintenance](MAINTENANCE.md). v0.2.0 is tagged and published as a GitHub Release; it is not published on npm.

```sh
npm ci --include=optional --ignore-scripts --no-audit --no-fund
node bin/maxiaojian-publish.mjs studio demo
```

离线演示使用新目录，不需要凭据。 / The offline demo requires a fresh directory and no credentials.
