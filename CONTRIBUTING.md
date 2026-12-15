# Contributing / 贡献指南

Use synthetic data only. No live account writes, screenshots containing user data, browser sessions or credentials in fixtures, CI or bug reports. Report with the version, OS, reproducible fictional input and sanitized code, not a full log. See [privacy](docs/PRIVACY.md) and [maintenance](docs/MAINTENANCE.md).

| 修改点 | 代码与应验证的约束 |
| --- | --- |
| CLI 与配置 | bin/ → lib/studio/cli.mjs、store.mjs、schemas/；未知参数、错号、覆盖和密钥字段必须被拒绝 |
| 排版 | editor.mjs、art.mjs、build.mjs；同稿换人设、图序、恶意 HTML、越界路径与指纹漂移 |
| API | wechat.mjs 只处理 HTTP 合同；workflow.mjs 持久化预留并检查原 ID。对每个新增写入点测试超时、回读不符和重复调用 |
| 统计 | learning.mjs；同号、同日、同篇、缺数和修订；比较不能混入其他来源 |
| 原生平台 | core/ 与 lib/wrapper/；保留身份、素材、一次提交与原生回读保护。不要把特定账号或个案恢复规则带进新接口 |

Use Node 22/24; run in the checkout:

```sh
npm ci --include=optional --ignore-scripts --no-audit --no-fund
npm run check
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
npm pack --ignore-scripts
python3 scripts/audit_archive.py maxiaojian-publish-0.2.0.tgz --source . --output .publish-audit.json
```

归档使用 package.json 精确白名单；新增文件同时更新白名单和说明。不要提交本地检查输出。装有 Gitleaks 时也执行 `gitleaks dir --redact .` 和 `gitleaks git --log-opts="--all --full-history" --redact .`。扫描不证明没有任何未知秘密；风险披露见 [隐私说明](docs/PRIVACY.md)。测试请使用 demo.mjs 的内存 transport 或等价模拟，禁止用真实账号“验证”。
