# Studio 操作手册 · 0.2

[首页](../README.md) · [避坑记录](PITFALLS.md) · [旧入口与多平台](NATIVE.md)

以下示例在仓库根目录使用 Bash/Zsh。定义一个仅在当前终端有效的短命令，或把每行的 `pub` 换成 `node bin/maxiaojian-publish.mjs studio`。PowerShell 可定义 `function pub { node bin/maxiaojian-publish.mjs studio @args }`。

```sh
pub() { node bin/maxiaojian-publish.mjs studio "$@"; }
pub --help
```

## 初始化与目录

```sh
pub init
pub doctor
pub build --account notes
```

已在首页执行过 init 就**不用重复**。init 和 demo 拒绝覆盖；所有命令都可带 `--dir`，指定工作根目录（最后一级由 init 创建，父目录要存在）。默认根目录是当前目录下的 `.publish`；demo 用 `.publish-demo`。建议个人长期使用时放在仓库之外。切换终端后要回到相同目录，不能把两份工作区当成能同步去重的同一份账本。

```text
.publish/
  profiles.json          账号代号、人设、凭据变量前缀；不放密钥
  article.md / native.md 可编辑的稿件；图片与稿件同目录或放子目录
  runs/<id>/
    manifest.json        人设摘要、标题候选、图序、源文件和成品 SHA-256
    preview.html         在浏览器打开；含标题、摘要和封面示意
    article.html         正文片段；上传时替换本地图片引用
    article.txt          纯文本交接，不含图；图位见 manifest
    cover.png            标题封面或自有封面居中裁切
    image-1.png          按出现顺序编号；自有正文图片转为 .jpg
    native.json          仅原生适配器支持时生成，含当前机器的绝对路径
  ledger.json            身份绑定、分阶段写入记录、平台 ID、逐日指标及修订
  writer.lock            有写事务时出现；不属于普通清理文件
```

构建 ID 是清单 SHA-256 前 24 位，含源文件、平台、账号、人设和渲染产物指纹。相同输出可复用，换字体、换素材、改人设都可能产生新 ID。**操作的是已核对的快照，不是磁盘上最新的 Markdown**。发表后仍保留原目录用于对账。文件权限按本地私有目录设计，Windows 用户请自行检查 ACL。

## 配置人设

参考 [profiles.json](../examples/profiles.json) 和 [Schema](../schemas/profiles.schema.json)。删去不需要的账号即可，至少保留一个。文件是 JSON，不支持注释或重复键。编辑后运行 doctor。

| 字段 | 含义 |
| --- | --- |
| key / platform | 唯一小写代号（首字符字母，其后字母、数字、下划线、短横线），不是平台登录名。平台见下文 |
| envPrefix | 仅公众号必填，唯一大写前缀。例如 NOTES 将读取 NOTES_APP_ID、NOTES_APP_SECRET。不要填值本身 |
| author / positioning / audience | 署名（最多 16 字）、一句话定位、目标读者。后两项进入编辑简报，受众参与部分拟题和选题，不会自动改写正文 |
| tone / columns | friendly 面向读者、analytical 对照观察、practical 操作清单。栏目首项为默认；栏目名用于署名栏、封面与复盘分组 |
| theme / color | paper 侧线标题、journal 下划线标题；颜色是较深的 #RRGGBB，过浅会拒绝 |
| requireOriginal | 公众号可选。若必须在平台勾选原创，设为 true：内置新稿接口会停止，交由本人在平台处理。权利确认不是原创声明 |

## 写稿与配图

[完整示例](../examples/article.md) · [适合原生导出的纯文字示例](../examples/native.md)

```md
---
title: 窗台上的薄荷，今天需要浇水吗？
titleMode: keep
topic: 薄荷浇水
column: 阳台实验
color: "#235447"
theme: journal
---

先看土表，再掂一掂花盆。

![观察顺序：看土、掂盆、记日期](card)

## 第二天

只和昨天的同一盆比较。
```

- 首段可用成对的 `---` 包住 YAML，字段为单行字符串；颜色、数字和特殊字符要加引号。可覆盖 author、positioning、audience、column、tone、theme、color、digest、cover、title、titleMode、topic；其他字段拒绝。栏目须来自所选人设。
- 有 title 或开头的一级标题时默认 keep，先取 title；首个一级标题不重复进入正文。没标题时从 topic 或正文开头提炼。rewrite 按口吻生成候选，优先以 topic 为题眼。检查 `candidates` 后可把选定结果写进 title 并设 keep。最多 64 字；摘要可自填 120 字内，不填截取正文开头。模板不核实事实，也不会把标题承诺自动写进正文。
- 支持段落、标题、引用、粗体、列表、代码、基础表格等；拒绝原始 HTML、超链接、任务框和远程图片。HTML 使用内联样式。封面仅在预览页模拟展示，不重复插到正文开头。
- `cover: photos/cover.jpg` 选择自己的封面，不填则绘制 1200×510 PNG；`![说明](photos/a.jpg)` 原位插图，`![说明](card)` 绘制文字图卡，不是 AI 摄影。图片说明必填。图片限稿件目录中真实 PNG/JPEG，单文件 ≤10 MiB、≤4000 万像素，处理后正文图 ≤1 MiB。建议每图单独一段。检查裁切、字形、图位、版权和隐私。
- `--file` 相对当前终端路径；图像相对 Markdown。用 `pub build --account notes --file ./my-article.md`。本地预览并不保证平台编辑器原样保留样式。

## 首次发表

只适用于自己的 `wechat_official`。先在微信公众平台的开发设置确认账号、AppID、接口权限与调用机器出口 IP 白名单。确保可以使用素材、草稿、发表、库存和数据分析接口。首次令牌成功后将 **AppID 摘要** 与账号 key 在本地绑定，防止后续环境变量串号；这不证明后台显示名或首轮输入正确。别用同一个账号测试多个工作目录。

**1．给当前终端提供凭据。** 推荐本机密码管理器的进程环境注入。也可在可信的交互式终端运行下面的 Python 命令，隐藏输入并在子 shell 使用（不要打开命令跟踪，不要把值放进命令行或配置文件）。结束时 `exit` 退出这个子 shell。

```sh
python3 -c 'import os,getpass; os.environ["NOTES_APP_ID"]=getpass.getpass("AppID: "); os.environ["NOTES_APP_SECRET"]=getpass.getpass("AppSecret: "); shell=os.environ.get("SHELL","/bin/sh"); os.execl(shell,shell)'
pub() { node bin/maxiaojian-publish.mjs studio "$@"; }
pub doctor
pub build --account notes
```

Python 并非运行工具的依赖。doctor 的 LOCAL_FORMAT_OK 仅说明本地格式，不请求令牌。初次使用请单独核对密钥属于目标号。拿以下命令中的 ID 换成上一步输出的 id；后续始终用同一份快照。

**2．离线检查。** 无 `--execute` 时不会登录、上传或建稿。

```sh
ID='YOUR_BUILD_ID'
pub draft --account notes --id "$ID"
```

**3．仅创建草稿。** 下一条命令会真实上传并写入草稿箱，必须先核对预览和操作授权。完整分页查已发表和草稿标题，发生重名或清单不完整提前停；先上传封面和正文图，再新增一篇草稿，按 media_id 读回比对。DRAFT_VERIFIED 后去草稿箱人工检查最终显示。

```sh
pub draft --account notes --id "$ID" --execute --confirm-rights
```

**只测草稿就停在第 3 步**。要清理测试稿见下方「删除测试草稿」，不要执行第 4 步。

**4．仅在确认要公开时提交一次。** 再查已发库存、重新读原草稿，核篇数、题名、署名、摘要、封面 ID 与正文（含图片顺序）。草稿读回只兼容实测的一种正文图转换：同一 `mmecoa.qpic.cn/sz_mmecoa_png` 图片的 HTTP `src`（`/0?from=appmsg`）变成 HTTPS `data-src`（`/640?from=appmsg`）。图像标识、顺序、其他属性和正文仍须匹配；不把这条规则套到正式文章回读。无群发、定时群发或代勾原创。

```sh
pub publish --account notes --id "$ID" --execute --confirm-rights
```

**5．按原 ID 取结果。** SUBMITTED 是受理，PROCESSING 仍在处理。仅后者需要稍后再查 status；不要再 publish。PUBLISHED 要求状态成功且正式文章按 article_id 回读匹配，仍不是匿名公开网页、关注者送达或阅读量证明。

```sh
pub status --account notes --id "$ID" --live
pub history --account notes
```

## 删除测试草稿

删除不可撤销，不是发表步骤。只接受本工作区直接建成、已核对且未提交的单篇草稿。先从 `history` 的**同一条**记录取得构建 `id` 和草稿 `mediaId`，不要使用封面 ID、标题或手动补核的 ID。

```sh
pub history --account notes
ID='YOUR_BUILD_ID'
MEDIA_ID='YOUR_DRAFT_MEDIA_ID'
pub delete-draft --account notes --id "$ID" --media-id "$MEDIA_ID"
```

上面只演练。核准账号、标题、两个 ID 并确认确实要删除后，才单独执行：

```sh
pub delete-draft --account notes --id "$ID" --media-id "$MEDIA_ID" --execute --confirm-delete
```

程序先按原 ID 读回比对，再删除并用同一 ID 查询。仅当删除返回 `errcode: 0`，且随后查询返回 `40007`，才记录 `DRAFT_DELETED`。单独的 40007 不是删除证明。保留上传素材、本地快照与账本，不允许重建同稿。

## 统计与推荐

有四个不同的 ID：本地 `id` → 草稿 `mediaId` → 发表请求 `publishId` → 正式作品 `articleId`。**统计另用 msgid**，形如数字加下划线和篇序。不要从上述四个 ID 拼一个。请在有数据的统计日查 inventory，和账号后台的作品、题名、发表日逐项对应；列表缺题名时也必须有独立核对依据。不能唯一确认就停止。

```sh
pub inventory --account notes --date 2026-06-02 --live
pub metrics --account notes --id "$ID" --published 2026-06-01 --date 2026-06-02 --msgid 10000_1 --confirm-match --live
pub recommend --account notes --offset 1 --from 2026-06-01 --to 2026-06-30
```

例子里的日期和 msgid 都是虚构值，请替换。inventory 列出该日阅读接口的单篇候选，不是全量作品清单。metrics 只处理已按 ID 回读的稿；`--confirm-match` 是你对跨接口对应关系的确认，不能拿来猜测。读取 `getarticleread` 和 `getarticleshare` 同一统计日、同一 msgid 的 detail.read_user 和 detail.share_user，指人数而非次数。可加 `--detail` 另查 `getarticletotaldetail`，外层精确匹配发表日和 msgid，内层按统计日取点赞人数、收藏人数、评论数等；不把不同口径拼成一个数。

同一观察原样重取返回 UNCHANGED；有修订则保留旧记录并增加 revision。单侧缺数保留 null，0 是实测零，接口异常、两侧均无效或多行歧义时不写新成绩。API 不提供某篇数据时请核对权限、报表口径和可用日期；不以账号总览代替。不会自动轮询。

### 导入已有成绩（不连接平台）

用新目录演练，**不要把假数据导入真实工作区**。换成自己的 JSON 前先读 [格式示例](../examples/history.json)。导入是本地写操作，整批校验通过才落盘。每行只允许示例字段，账号和平台须一致。非公众号也可用稳定的作品 ID 字符串填 msgid。只有浏览次数、无法确认独立人数时，不要硬填 readUsers。

```sh
pub init --dir .publish-demo-import
pub import --dir .publish-demo-import --account notes --file examples/history.json
pub recommend --dir .publish-demo-import --account notes --source import --offset 1
```

### 如何读排序

仅同一平台、账号、来源（默认 api 或指定 import）、发表日区间和稿龄的最新观察可比较。`--offset 1` 是**发表次日当天**，不是两天累计；0 是发表当天。日期上下界均包含。跳过延迟和缺项，至少三篇且有人阅读才排序，否则 INSUFFICIENT_DATA。

每篇得分 = 60 × log(1+读者)/本组最大对数值 + 40 × 该篇分享指标/本组最大分享指标。分享指标为 min(1, 分享人数/(阅读人数+20))，全零时该项为零。每栏取平均后，加入两个全组均值作为小样本缓冲；按分数降序。取栏内高分主题提一个未见的后续标题，同时列样本 ID、较弱反例（有差距时）、均值和置信等级。每栏不到八篇为 low，否则 medium；这是启发式比较，不是置信区间或因果推断。选定后自行写入下一稿 topic，不会自动建稿或调度。

## 多平台交接

```sh
pub build --account column --file examples/native.md
```

按 `route` 判断：wechat 走上述接口；native 输出 `native.json`，请检查纯文本转换、标题、封面与账号，并用 [原生配置](CONFIGURATION.md) 将**相同平台和 key** 绑定到自己授权的 Ego 会话。把原生包路径传给 `node bin/maxiaojian-publish.mjs /path/to/native.json --action check`，后续见 [原生流程](NATIVE.md)。该检查可能读取平台，和 Studio 的离线演练不同。Studio 账本不代替旧原生回执。

支持 toutiao、zhihu、sohu 导出；知乎已有文章编辑页受保护。搜狐原位图要求每张图有唯一前段且一段一图，原生视觉复核仍适用。其他未核验图位、baijiahao 和 netease 会返回 manual，使用 article.txt、manifest 图序和图片在原平台核对；**没有自动上传或发表**。需要更多平台见 [能力表](SUPPORT.md)。

## 失败恢复

CLI 在错误时输出 JSON 和非零退出码；先看 code、hint，再看 history 的 pending、events 及最后一个已知 ID。DRY_RUN 不验证网络或远端权限。遇到不确定结果，保留目录，不重复点击。

| 结果 | 处理 |
| --- | --- |
| MISSING_DEPENDENCY / 缺字 | 在目标系统用首页安装命令，不要跨系统复制 node_modules；补相应字体后重新生成预览 |
| WECHAT_40164 / WECHAT_48001 | 先核出口白名单或权限。请求被明确拒绝且无 pending 才能在原任务继续；已成功素材会复用 |
| INCOMPLETE_INVENTORY / REMOTE_COLLISION / PRIOR_WORK | 前者是库存证据不足，后两者可能已有草稿或作品。去原号核对 ID 集合和正文，不改题绕过 |
| DRAFT_CREATED / CONTENT_MISMATCH | 已有 mediaId 只用 status 回读。若有变化，核对原草稿及平台自动转换；不能再建一篇来试 |
| DRAFT_DELETE_ACCEPTED / DRAFT_STILL_PRESENT | 已收到删除成功响应，尚未证实草稿消失。只用原构建 ID 执行 `status --live`，不再删除 |
| pending 为 draft/delete | 没有明确删除回执。即使查询报 40007 也不能倒推删除成功；保留现场，人工核对原号，不重删 |
| TRANSPORT_UNKNOWN / UNKNOWN_NO_RETRY | history 有 mediaId 或 publishId 时先 status。仅在原请求结果丢失且从可靠原回执找回 ID 时，给 status --live 加 --media-id 或 --publish-id。后者须正式文章已可回读。上传未知、无 ID 或无法比对时停在人工核对，不自动补传 |
| BUSY | 核对 writer.lock 所列进程；若已异常退出，先备份整个目录，确认没有其他写进程，再归档残留进程锁。**不得移除 ledger 中的 pending** |
| FAILED / REVIEW_FAILED / ORIGINALITY_FAILED / DELETED / BANNED | 保留平台回执，回到原平台处理。程序不自动重发或代处理本人验证 |
| ACCOUNT_CHANGED / RUN_MISMATCH / ASSET_CHANGED | 核原号、原目录、快照及备份，不重置绑定。旧任务仍用原环境，不把新构建号套到旧稿 |
