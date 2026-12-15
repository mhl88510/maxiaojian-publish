# maxiaojian-publish

简体中文 · [English](README.en.md) · **v0.2.0 已发布** · Node.js 22+ · MIT

## 它能帮你干什么

你写一篇 Markdown，剩下的交给它：

- **按你的人设出稿**：标题、排版、封面、正文配图，都按你给每个公众号配好的作者、定位、受众、口吻、栏目和配色来——同一篇稿子，两个号出来是两种样子。
- **进你自己的草稿箱**：稿子核对好，用你自己的公众号凭据建草稿、按原 ID 回读确认，不经任何第三方。
- **发表并回收数据**：发表后把每篇的阅读、分享人数拉回本地账本。
- **告诉你下一篇写什么**：按同账号、同来源、同稿龄的历史成绩给选题排序——数据不够就直说不够，不瞎排。

头条、搜狐、知乎的图文和抖音、小红书等视频平台也有各自的路径，见下方「选对入口」。

[实战避坑：症状、原因与处理](docs/PITFALLS.md) —— 这套工具在真实账号上踩过的坑都在这儿，先看能省很多事。
[工作室操作手册](docs/STUDIO.md) · [多平台路径](docs/SUPPORT.md) · [升级](docs/MAINTENANCE.md) · [版本变化](CHANGELOG.md)

## 三步跑起来

### 第一步：demo——不用密钥，先跑通全程

只需要 Git、Node.js 22/24、npm 和能显示稿件文字的系统字体（中文无字形时先装中文字体）。不需要全局安装，不会替换其他同名命令。

```sh
git clone https://github.com/mhl88510/maxiaojian-publish.git
cd maxiaojian-publish
npm ci --include=optional --ignore-scripts --no-audit --no-fund
node bin/maxiaojian-publish.mjs --version
node bin/maxiaojian-publish.mjs studio demo
```

版本应该是 `0.2.0`；若得到 0.1 或没有 `studio`，说明检出的是旧版。打开输出中第一条 `preview` 路径，看标题、封面、正文和图卡；再看 `recommendations.ideas`：示例中“阳台实验”平均读者比“工具箱”少，但分享更多，排在前面。demo 里的四篇稿件走的是内存模拟接口，工作目录为 `.publish-demo/`，不会上传、不建真草稿、不产生真实阅读数。重跑换新目录，如 `studio demo --dir .publish-demo-2`。

### 第二步：init——配上你的人设

```sh
node bin/maxiaojian-publish.mjs studio init
node bin/maxiaojian-publish.mjs studio doctor
```

在 `.publish/profiles.json` 里把示例作者改成你自己的：作者、定位、受众、口吻、栏目、配色，每个号一份。初次看到 `MISSING_OR_INVALID` 是说接口凭据还没设置，不影响排版出稿。

### 第三步：build——出你的第一篇稿

```sh
node bin/maxiaojian-publish.mjs studio build --account notes
node bin/maxiaojian-publish.mjs studio build --account lab
```

把 `.publish/article.md` 换成你的文章（也可 `--file ./自己的文章.md`）。封面可以用自己的 PNG/JPEG，也可以让它按标题自动绘制；正文支持原位插图和说明图卡。想保留原题就写 `titleMode: keep` 和 `title`。同一篇稿子用两个号各 build 一次，对比标题和版式——人设有没生效，一眼就知道。改完重新 build、打开新预览，不要直接编辑快照。

## 从出稿到复盘

- **建草稿**：`node bin/maxiaojian-publish.mjs studio draft --account notes --id YOUR_BUILD_ID`（把 ID 换成刚核过的 `build.id`）。这条命令默认只演练；正式写入要在本机设置环境变量、显式授权，再按原 ID 回读，完整命令见 [首次发表](docs/STUDIO.md#首次发表)。
- **发表与状态**：发表是独立的一步授权；发表状态用 `status --live` 回读，请求被受理不等于已发表。
- **复盘与选题**：发表状态不是阅读量。用 [统计与推荐](docs/STUDIO.md#统计与推荐) 把官方统计对应到同一篇文章、按天取阅读和分享；选题排序要求至少三篇可比样本，证据不足会给出原因，不自动发下一篇。也可以先在隔离目录体验历史导入。

## 选对入口

| 我想做什么 | 入口 | 说明 |
| --- | --- | --- |
| 新写一篇公众号 | [studio](docs/STUDIO.md) | 凭据用自己的 AppID/Secret，只放本机环境变量；不需要 Ego、Baoyu、AWS |
| 头条、搜狐、知乎图文 | [studio build → 原生工作台](docs/STUDIO.md#多平台交接) | 用原账号的 Ego Lite 交接 |
| 百家号、网易号 | [人工交接、历史导入](docs/SUPPORT.md) | 人工交接，见「边界与没做到的事」 |
| 抖音、小红书、视频号、Bilibili 等视频 | [原生使用手册](docs/NATIVE.md) | 需账号矩阵、Ego、ffmpeg/ffprobe |
| 继续 0.1 任务 | [旧包配置](docs/CONFIGURATION.md) | 原命令、账本和外部后端保留，不要换到新入口重发 |

## 边界与没做到的事

把丑话集中说在这里——都是事实，省得你用到了才发现：

- **没有群发**：发表 ≠ 群发，群发功能没有实现。
- **验证范围有限**：公众号草稿链（上传、建稿、按 ID 回读、删稿）已在 macOS 上用一个真实服务号、一篇带封面和正文图卡的稿子实测通过；但 freepublish 正式发表、发表状态与正式文章回读、stats 统计目前只有模拟接口验证。其他平台实发、Windows、Linux、其他账号和图片变体未在本轮验证。模拟、单元测试和历史回执不代表你的账号已通过线上验证。
- **百家号、网易号**不提供通用自动提交新稿，只有人工交接和历史导入。
- **头条/搜狐/知乎**的图片写入未核验时只交人工稿，不自动硬发；已有编辑页不会强行续发。各视频平台的最终提交和回读能力各不相同。
- **凭据只放本机**：AppID/Secret 只通过本机环境变量传入（如示例账号的 `NOTES_APP_ID`、`NOTES_APP_SECRET`），不走命令行参数、不写进仓库文件；不要把私有配置、素材、账本或未脱敏的日志提交进仓库。详见 [隐私与安全](docs/PRIVACY.md)。
- **真实写入有前提**：需要你自己的 AppID/Secret、IP 白名单和接口权限，缺一样都写不进去（但排版出稿不受影响）。

## 结果不明时怎么办

先查 `studio history --account notes`，再按 [恢复表](docs/STUDIO.md#失败恢复) 对账。不要删锁、换号、换工作目录或改标题补投。

## 开发与反馈

```sh
npm run check
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

[贡献与代码结构](CONTRIBUTING.md) · [隐私与安全](docs/PRIVACY.md) · [可选 Agent Skill](skills/maxiaojian-publish/SKILL.md) · [维护、卸载与反馈](docs/MAINTENANCE.md)

维护者 [mhl88510](https://github.com/mhl88510) · [MIT](LICENSE) · [组件许可](LICENSE.upstream-MIT) · [来源与归属](NOTICE.md)
