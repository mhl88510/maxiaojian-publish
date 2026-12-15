# 原生工作台与旧版包 / Native workspace and legacy packages

从仓库根目录执行。先读 [平台边界](SUPPORT.md) 与 [Ego 指南](EGO-SETUP.md)。除旧版公众号外，这里通常需要 Ego Lite、ego-browser 和本人已授权会话。视频还需要 ffmpeg 与 ffprobe。以下示例假定 CLI 已安装；不安装时把命令名替换为 `node bin/maxiaojian-publish.mjs`。安装到全局可能覆盖同名入口。旧包的 --account-status 和 --list 不检查 Studio 的 API 凭据。

Run from the repository root. Use your authorized Ego Lite workspace and the correct native account matrix; video requires ffmpeg and ffprobe. Replace the command name with `node bin/maxiaojian-publish.mjs` when not globally installed. Old WeChat packages require external tools; Studio does not.

## 原生工作台第一次使用

### 1. 配置自己的目标

将 `examples/accounts.json` 复制到自己的私有目录，替换虚构账号和 Ego 绑定。`profileId`、`taskSpaceId`、`pageLabel`、`targetId` 的只读获取方式见 [Ego 配置指南](EGO-SETUP.md)。示例不能直接发布。

```sh
mkdir -p my-private
if [ ! -e my-private/accounts.json ]; then
  cp examples/accounts.json my-private/accounts.json
fi
export SCHOOL_PUBLISHER_ACCOUNT_MATRIX="$(pwd)/my-private/accounts.json"
export VIDEO_PUBLISHER_CONFIG="$(pwd)/my-private/video-config.json"
node core/config.mjs onboard --source-dir /path/to/your/media --available-platform douyin
maxiaojian-publish --account-status douyin demo_owner
```

上述复制步骤保留已有账号文件。先编辑 `my-private/accounts.json`，将虚构值替换为自己的真实绑定，并把 `/path/to/your/media` 改为自己的媒体目录，再运行配置及账号检查命令。

这里的 `demo_owner` 应与自己配置中的账号 key 对应。账号不符、登录失效或工作空间未交由 Agent 控制时，应先处理阻塞，不要换账号绕过。

### 2. 准备并检查内容

视频格式参考 `examples/native-video.json`，图文参考 `examples/native-article.json`。替换为自己的文件、内容和目标后检查：

```sh
maxiaojian-publish /path/to/package.json --action check
```

### 3. 执行获授权的动作并回读

视频先准备，再使用返回的 `preparedStatePath` 最终提交：

```sh
maxiaojian-publish /path/to/package.json --action draft --execute --confirm-original-rights
maxiaojian-publish /path/to/package.json --action publish --prepared-state /path/to/state.json --execute
maxiaojian-publish /path/to/package.json --action status
```

`draft` 可能上传素材、填写编辑器或保存草稿；`publish` 可能公开发表。已打通的图文路径可使用 `--action publish --execute`，但文章续传仍须满足原后端的具体凭据和编辑器条件。公众号按草稿 `mediaId` 提交，再按 `publishId` 回读。

重复或未知结果先对账。不要删除锁／回执、改标题或换后端来补发。

具体文章 selectors、公众号外部工具、视频回读路由与配置项见 [配置说明](CONFIGURATION.md)。默认运行记录使用独立的 `~/.maxiaojian-publish`，不会复用原生产账本。

## Native workflow: first use

### 1. Configure your own destination

Copy `examples/accounts.json` to your private directory and replace the fictional account and Ego bindings. See the [Ego setup guide](EGO-SETUP.md) for read-only ways to obtain `profileId`, `taskSpaceId`, `pageLabel`, and `targetId`. The example cannot be used for real publication as supplied.

```sh
mkdir -p my-private
if [ ! -e my-private/accounts.json ]; then
  cp examples/accounts.json my-private/accounts.json
fi
export SCHOOL_PUBLISHER_ACCOUNT_MATRIX="$(pwd)/my-private/accounts.json"
export VIDEO_PUBLISHER_CONFIG="$(pwd)/my-private/video-config.json"
node core/config.mjs onboard --source-dir /path/to/your/media --available-platform douyin
maxiaojian-publish --account-status douyin demo_owner
```

The copy step preserves an existing account file. Edit `my-private/accounts.json` to replace fictional values with your own bindings and replace `/path/to/your/media` with your media directory before running the configuration and account checks.

`demo_owner` must match the account key in your configuration. If identity does not match, the login has expired, or the workspace is not under authorized agent control, resolve that blocker first. Do not switch accounts to bypass it.

### 2. Prepare and check content

Use `examples/native-video.json` for the video format or `examples/native-article.json` for articles. Replace the files, content, and destination with your own, then check:

```sh
maxiaojian-publish /path/to/package.json --action check
```

### 3. Execute an authorized action and read back the result

For video, prepare first, then use the returned `preparedStatePath` for final submission:

```sh
maxiaojian-publish /path/to/package.json --action draft --execute --confirm-original-rights
maxiaojian-publish /path/to/package.json --action publish --prepared-state /path/to/state.json --execute
maxiaojian-publish /path/to/package.json --action status
```

`draft` may upload media, fill an editor, or save a draft. `publish` may make content public. Implemented article paths can use `--action publish --execute`, but continuation still requires the original backend's specific receipts and editor conditions. For WeChat Official Accounts, submit using the draft's `mediaId`, then read back using `publishId`.

Reconcile duplicate or uncertain results first. Do not delete locks/receipts, change titles, or switch backends to submit again.

See [configuration details](CONFIGURATION.md) for article selectors, external WeChat tools, video readback routes, and configuration options. Runtime records use the separate `~/.maxiaojian-publish` directory by default rather than reusing the original production ledger.
