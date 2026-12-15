# maxiaojian-publish

[简体中文](README.md) · English · **0.2.0 source candidate** · Node.js 22+ · MIT

Turn Markdown into a styled article with a cover, review a local preview, create and publish a WeChat Official Account draft, collect article-level readings and shares, and rank ideas for the next piece. Separate native workflows cover other article and video platforms.

## First run: no credentials or browser

Use a checkout containing 0.2.0. You need Git, Node.js 22 or 24, npm and a system font that covers your article (the sample uses Chinese). No global install required.

```sh
git clone https://github.com/mhl88510/maxiaojian-publish.git
cd maxiaojian-publish
npm ci --include=optional --ignore-scripts --no-audit --no-fund
node bin/maxiaojian-publish.mjs --version
node bin/maxiaojian-publish.mjs studio demo
```

Check for version 0.2.0; never assume a tag or registry release exists. Open the first `preview` path. The isolated `.publish-demo` contains four fictional works, simulated HTTP responses, local receipts and two ranked ideas. No network requests after installation. To repeat, use a new directory with `--dir .publish-demo-2`. Prompts and editorial templates currently use Chinese.

## Work on your own article

```sh
node bin/maxiaojian-publish.mjs studio init
node bin/maxiaojian-publish.mjs studio doctor
node bin/maxiaojian-publish.mjs studio build --account notes
node bin/maxiaojian-publish.mjs studio draft --account notes --id YOUR_BUILD_ID
```

The last command is a dry run. Edit `.publish/profiles.json` and `.publish/article.md` or pass `--file`. Choose audience, author, positioning, tone, columns, theme and color. Supply a local PNG/JPEG cover or generate one. Use `![description](card)` for an inline card. Rebuild and inspect the new preview; never edit the hashed snapshot. Keep the entire private workspace, including the ledger, in one place.

For the example account, supply `NOTES_APP_ID` and `NOTES_APP_SECRET` through a private environment, never through arguments or repository files. Check permissions, IP allowlist and the exact destination first. The built-in Studio route needs neither Ego nor external WeChat scripts. Both `draft` and `publish` require explicit `--execute --confirm-rights` on separate invocations. Publishing is not mass messaging. Read back using `status --live`; an accepted request is not publication. Never retry an uncertain write. Use `history` first. Match the official stats message ID to the same article, then collect daily user counts via `metrics`. Ranking requires at least three comparable samples; manual imports stay separate.

[Full command reference and recovery (Chinese)](docs/STUDIO.md) · [Field notes (Chinese)](docs/PITFALLS.md) · [Native quick start](docs/NATIVE.md) · [Ego setup](docs/EGO-SETUP.md). Native workspaces need your own authorized session. Unsupported inline-image paths require manual handoff. Existing 0.1 packages retain their original dependencies and receipts. Never replay them as new work.

## Contributing

Run `npm run check`, `npm test` and `python3 -m unittest discover -s tests -p 'test_*.py'`. Synthetic checks do not certify live accounts. [Maintenance](docs/MAINTENANCE.md) · [Changes](CHANGELOG.md) · [Privacy](docs/PRIVACY.md) · [Contribution guide](CONTRIBUTING.md).

Maintained by [mhl88510](https://github.com/mhl88510) · [MIT](LICENSE) · [Component license](LICENSE.upstream-MIT) · [Attribution](NOTICE.md)
