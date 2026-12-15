---
name: maxiaojian-publish
description: Publish validated media/articles through exact account-bound native platform workflows, with explicit execution and readback.
---

0.2 新稿先读 docs/STUDIO.md。使用仓库自己的 bin/maxiaojian-publish.mjs studio；用 demo 或 build 核对成品，首次用 init，已有目录不覆盖。核对同一账号、快照 ID、权利和每个动作的授权；draft 与 publish 分开，仅读状态用 status --live。不得把模拟结果当线上状态，不能根据标题猜 msgid。不要读取或打印密钥，判断格式用 doctor。先查 history，结果未知不重投。原生导出不代表上传；不要把人工交接标成自动完成。

旧版原生路由：先读仓库 README.md、docs/SUPPORT.md 和 docs/CONFIGURATION.md。确认安装者自己的目标账号、内容和操作授权，使用已有 Ego 连接，不导出登录凭据、不猜目标、不切到别的账号。

先 check，再对获授权的 draft/publish 加 --execute。视频先准备，再携指定 PREPARED 状态最终提交。缺权利确认、身份、素材绑定、封面或平台状态证据就停止。提交一次后精确 ID 回读；未知结果先对账，不换后端、删锁或重发。保留原版所有平台门禁。

离线 tests/simulate 只验证合成流程，不当成真实发布；示例媒体是假字节。固定业务救援接口不适用于其他内容或安装者，不尝试填入旧任务数据绕过。
