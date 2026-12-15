# maxiaojian-publish

[简体中文](README.md) · English · **v0.2.0 released** · Node.js 22+ · MIT

## What it does for you

You write one Markdown file. It takes care of the rest:

- **Drafts in your voice**: title, layout, cover and inline images follow the persona you configure for each account — author, positioning, audience, tone, columns, theme and color. The same article built for two accounts comes out looking like two different publications.
- **Into your own draft box**: once you've reviewed the preview, it creates the draft on your own WeChat Official Account with your own credentials and reads it back by ID to confirm. No third-party service in between.
- **Publishes and brings the numbers back**: after publication it collects each article's daily readers and sharers into a local ledger.
- **Tells you what to write next**: it ranks topic ideas against comparable history — same account, same source, same article age — and says so plainly when there isn't enough data instead of guessing.

Article platforms (Toutiao, Sohu, Zhihu) and video platforms (Douyin, Xiaohongshu, and more) have their own routes; see "Pick your entry point" below.

[Field notes: symptoms, causes, fixes](docs/PITFALLS.md) — every pitfall this toolkit hit on real accounts, written down so you don't have to hit them again. (In Chinese.)
[Studio manual](docs/STUDIO.md) · [Platform paths](docs/SUPPORT.md) · [Maintenance & upgrades](docs/MAINTENANCE.md) · [Changelog](CHANGELOG.md)

## Get running in three steps

### 1. Demo — the whole flow, no credentials

You need Git, Node.js 22 or 24, npm, and a system font that covers your article's text (the sample uses Chinese). No global install required.

```sh
git clone https://github.com/mhl88510/maxiaojian-publish.git
cd maxiaojian-publish
npm ci --include=optional --ignore-scripts --no-audit --no-fund
node bin/maxiaojian-publish.mjs --version
node bin/maxiaojian-publish.mjs studio demo
```

You should see version `0.2.0`; if you get 0.1 or no `studio` command, your checkout is an older release. Open the first `preview` path and look at the title, cover, body and cards, then at `recommendations.ideas`. The four sample works run against an in-memory simulated interface in `.publish-demo/` — nothing is uploaded, no real draft is created, no real read counts exist. To repeat, use a new directory with `--dir .publish-demo-2`. Prompts and editorial templates currently use Chinese.

### 2. Init — set up your personas

```sh
node bin/maxiaojian-publish.mjs studio init
node bin/maxiaojian-publish.mjs studio doctor
```

Edit `.publish/profiles.json`: one persona per account (author, positioning, audience, tone, columns, theme, color). A `MISSING_OR_INVALID` note at this stage only means API credentials aren't set yet — layout and drafting don't need them.

### 3. Build — produce your first article

```sh
node bin/maxiaojian-publish.mjs studio build --account notes
node bin/maxiaojian-publish.mjs studio build --account lab
```

Replace `.publish/article.md` with your text, or pass `--file`. Supply a local PNG/JPEG cover or let it generate a title cover; use `![description](card)` for an inline card; set `titleMode: keep` with a `title` to keep your own headline. Build the same article for two accounts and compare — that's the fastest way to see personas working. After editing, rebuild and inspect the new preview; never edit the hashed snapshot.

## From draft to what-to-write-next

- **Draft**: `node bin/maxiaojian-publish.mjs studio draft --account notes --id YOUR_BUILD_ID` is a dry run. A real write needs your credentials in a private local environment (for the example account, `NOTES_APP_ID` and `NOTES_APP_SECRET` — never as arguments or repository files), explicit `--execute --confirm-rights` on separate invocations for draft and publish, and a read-back by the original ID. Full commands: [Studio manual](docs/STUDIO.md).
- **Publish & status**: publishing is a separate explicit step; check the result with `status --live` — an accepted request is not publication.
- **Review & next topics**: match the official stats message ID to the same article, then collect daily readers and sharers via `metrics`. Ranking needs at least three comparable samples; manual history imports stay separate, and insufficient evidence gets an explanation, not a guess.

## Pick your entry point

| Goal | Entry | Notes |
| --- | --- | --- |
| A new WeChat article | [studio](docs/STUDIO.md) | Your own AppID/Secret in local env vars; no Ego, Baoyu or AWS needed |
| Toutiao / Sohu / Zhihu articles | [studio build → native workbench](docs/STUDIO.md#多平台交接) | Hands off through your account's Ego Lite session |
| Baijiahao / NetEase | [Manual handoff, history import](docs/SUPPORT.md) | Manual handoff — see Boundaries |
| Douyin / Xiaohongshu / Channels / Bilibili video | [Native manual](docs/NATIVE.md) | Needs an account matrix, Ego, ffmpeg/ffprobe |
| Existing 0.1 jobs | [Legacy configuration](docs/CONFIGURATION.md) | Original commands, ledgers and backends stay; don't replay them through the new entry |

## Boundaries — what it doesn't do

All the fine print, in one place, in plain words:

- **No mass messaging.** Publishing is not mass send; mass messaging is not implemented.
- **Limited live verification.** The WeChat draft chain (upload, create, read back by ID, delete) was verified live on macOS against one real service account, with one article carrying a cover and an inline card. The freepublish submission, publication status and article readback, and the stats endpoints have so far been verified only against simulated HTTP. Other platforms' live sending, Windows, Linux, other accounts and image variants were not verified in this round. Simulated checks, unit tests and historical receipts do not certify your account.
- **Baijiahao and NetEase** have no generic automatic new-article submission — manual handoff and history import only.
- **Toutiao/Sohu/Zhihu**: when inline-image writing is unverified for a path, you get a manual handoff package instead of an automatic post; existing editor pages are not force-resumed. Video platforms differ in final submission and readback ability.
- **Credentials stay on your machine.** AppID/Secret are read from local environment variables only — never commit private configs, materials, ledgers or unredacted logs. See [Privacy & security](docs/PRIVACY.md).
- **Real writes need real permissions**: your own AppID/Secret, IP allowlist and API permissions. Missing any of them blocks writes (layout and drafting still work).

## When a result is unclear

Run `studio history --account notes` first, then reconcile against the [recovery table](docs/STUDIO.md#失败恢复). Never retry an uncertain write, and don't delete locks, switch accounts or working directories, or change the title to resubmit.

## Contributing

Run `npm run check`, `npm test` and `python3 -m unittest discover -s tests -p 'test_*.py'`. [Contribution guide](CONTRIBUTING.md) · [Privacy](docs/PRIVACY.md) · [Maintenance](docs/MAINTENANCE.md) · [Native quick start](docs/NATIVE.md) · [Ego setup](docs/EGO-SETUP.md).

Maintained by [mhl88510](https://github.com/mhl88510) · [MIT](LICENSE) · [Component license](LICENSE.upstream-MIT) · [Attribution](NOTICE.md)
