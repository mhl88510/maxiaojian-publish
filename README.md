# maxiaojian-publish

简体中文 · [English](README.en.md) · **0.2.0 源码候选** · Node.js 22+ · MIT

把一篇 Markdown 做成可预览的图文，用自己的公众号创建草稿、发表，再把逐篇阅读和分享人数带回本地，决定下一篇写什么。**不接账号也能体验从原稿到选题的全过程。**

[工作室操作手册](docs/STUDIO.md) · **[实战避坑：症状、原因与处理](docs/PITFALLS.md)** · [多平台路径](docs/SUPPORT.md) · [升级](docs/MAINTENANCE.md) · [版本变化](CHANGELOG.md)

## 先跑一次，不用密钥

在包含 0.2.0 的检出中运行。只需要 Git、Node.js 22/24、npm 和能显示稿件文字的系统字体；中文无字形时先装中文字体。已在仓库根目录就跳过前两行。

```sh
git clone https://github.com/mhl88510/maxiaojian-publish.git
cd maxiaojian-publish
npm ci --include=optional --ignore-scripts --no-audit --no-fund
node bin/maxiaojian-publish.mjs --version
node bin/maxiaojian-publish.mjs studio demo
```

版本应该是 `0.2.0`。若得到 0.1 或没有 `studio`，请核对检出版本；不要假定某个远端标签或 npm 同名包就是本版。不需要全局安装，不会替换其他同名命令。

打开输出中第一条 `preview` 路径，看标题、封面、正文和图卡。再看 `recommendations.ideas`：示例中“阳台实验”平均读者比“工具箱”少，但分享更多，排在前面。四篇稿件走的是**内存模拟接口**，工作目录为 `.publish-demo/`，不会上传、建真草稿或产生真实阅读数。重跑换新目录，如 `studio demo --dir .publish-demo-2`。

## 换成自己的稿件

```sh
node bin/maxiaojian-publish.mjs studio init
node bin/maxiaojian-publish.mjs studio doctor
node bin/maxiaojian-publish.mjs studio build --account notes
node bin/maxiaojian-publish.mjs studio build --account lab
```

1. **人设**：在 `.publish/profiles.json` 修改示例作者、定位、受众、口吻、栏目和配色。初次看到 `MISSING_OR_INVALID` 表示未设置接口凭据，不影响排版。对比两次输出：同一篇稿子，两种标题和版式。
2. **成稿**：改 `.publish/article.md`，也可传 `--file ./自己的文章.md`。支持自带封面、自动绘制标题封面、原位插图、说明图卡。只想保留原题就写 `titleMode: keep` 和 `title`。改完重新 build，打开新预览，不直接编辑快照。
3. **核对再写**：把下面的 ID 替换成刚核过的 `build.id`。这条命令默认只演练。正式设置本机环境变量、分两次授权写入、按原 ID 回读的完整命令见 [首次发表](docs/STUDIO.md#首次发表)。
4. **复盘**：发表状态不是阅读量。用 [统计与推荐](docs/STUDIO.md#统计与推荐) 查询逐篇数据，或先在隔离目录体验历史导入。证据不足会给出原因，不自动发下一篇。

```sh
node bin/maxiaojian-publish.mjs studio draft --account notes --id YOUR_BUILD_ID
```

## 选对入口

| 我想做什么 | 入口 | 额外要求与边界 |
| --- | --- | --- |
| 新写一篇公众号 | [studio](docs/STUDIO.md) | 真实写入需自有 AppID/Secret、白名单与接口权限；不需要 Ego、Baoyu、AWS。发表不等于群发 |
| 头条、搜狐、知乎图文 | [studio build → 原生工作台](docs/STUDIO.md#多平台交接) | 使用原账号的 Ego Lite。图片写入未核验时只交人工稿；已有编辑页不会强行续发 |
| 百家号、网易号 | [人工交接、历史导入](docs/SUPPORT.md) | 不提供通用自动新稿提交保证 |
| 抖音、小红书、视频号、Bilibili 等视频 | [原生使用手册](docs/NATIVE.md) | 需账号矩阵、Ego、ffmpeg/ffprobe；各平台最终提交和回读能力不同 |
| 继续 0.1 任务 | [旧包配置](docs/CONFIGURATION.md) | 原命令、账本和外部后端保留；不要换到新入口重发 |

**结果不明：先查 `studio history --account notes`，再按 [恢复表](docs/STUDIO.md#失败恢复) 对账。** 不要删锁、换号、换工作目录或改标题补投。不要提交私有配置、素材、账本或未脱敏的日志。

## 开发与反馈

```sh
npm run check
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

[贡献与代码结构](CONTRIBUTING.md) · [隐私与安全](docs/PRIVACY.md) · [可选 Agent Skill](skills/maxiaojian-publish/SKILL.md) · [维护、卸载与反馈](docs/MAINTENANCE.md)。模拟、单元测试和历史回执均不代表你的账号已通过线上验证。

维护者 [mhl88510](https://github.com/mhl88510) · [MIT](LICENSE) · [组件许可](LICENSE.upstream-MIT) · [来源与归属](NOTICE.md)
