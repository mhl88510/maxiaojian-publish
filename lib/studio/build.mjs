import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { folder, create, read, readJSON, need, fingerprint, json, sha, ledger } from './store.mjs';

function nativeExport(profile, article, assets, out) {
  const platform = profile.platform;
  if (platform === 'wechat_official') return { route: 'wechat' };
  if (!['sohu', 'toutiao', 'zhihu'].includes(platform) || (article.images.length && platform !== 'sohu')) {
    return {
      route: 'manual',
      reason: '当前原生合同未核验此平台或正文插图。请用 article.txt、图片和预览手动核对，不自动丢图。',
    };
  }
  const body = assets.get('article.txt').toString();
  const packet = {
    schoolAccount: { platform, accountKey: profile.key },
    backend: 'ego_article',
    title: article.title,
    body,
    coverPath: path.join(out, 'cover.png'),
  };
  if (article.images.length) {
    const anchors = new Set(article.images.map((img) => img.after));
    if (
      anchors.size !== article.images.length ||
      article.images.some(
        (img) => !img.after || body.split(/\n{2,}/).filter((p) => p === img.after).length !== 1,
      )
    ) {
      return { route: 'manual', reason: '搜狐图位需要唯一前段，每段最多一图；请调整 Markdown。' };
    }
    packet.images = article.images.map((i) => path.join(out, i.src));
    packet.inlineImages = article.images.map((i, n) => ({
      path: packet.images[n],
      role: i.alt,
      position: { kind: 'after_paragraph', text: i.after },
    }));
    packet.studio = {
      assetBindings: article.images.map((img, n) => ({
        path: packet.images[n],
        sha256: sha(assets.get(img.src)),
        size: assets.get(img.src).length,
      })),
    };
  }
  return { route: 'native', packet };
}
export async function build(dir, profile, file) {
  const mode = ledger(dir).mode;
  const source = read(file);
  need(source.length <= 1024 * 1024, 'ARTICLE_TOO_LARGE', 'Markdown 源文件不能超过 1 MiB。');
  const { render } = await import('./editor.mjs');
  const { assets, article } = await render(source.toString('utf8'), file, profile);
  const manifest = {
    version: 1,
    mode,
    account: profile.key,
    platform: profile.platform,
    profileHash: sha(json(profile)),
    sourceHash: sha(source),
    ...article,
    files: Object.fromEntries([...assets].map(([name, b]) => [name, sha(b)])),
  };
  const id = fingerprint(manifest);
  const runs = folder(path.join(dir, 'runs')),
    out = path.join(runs, id);
  const { packet, ...route } = nativeExport(profile, article, assets, out);
  if (!fs.lstatSync(out, { throwIfNoEntry: false })) {
    const tmp = path.join(runs, randomUUID());
    fs.mkdirSync(tmp, { mode: 0o700 });
    for (const [name, bytes] of assets) create(path.join(tmp, name), bytes);
    create(path.join(tmp, 'manifest.json'), json(manifest));
    if (packet) create(path.join(tmp, 'native.json'), json(packet));
    fs.renameSync(tmp, out);
  }
  loadRun(dir, profile, id);
  if (packet)
    need(
      read(path.join(out, 'native.json')).toString() === json(packet),
      'NATIVE_EXPORT_CHANGED',
      '请核对本地包和路径。',
    );
  return {
    id,
    account: profile.key,
    platform: profile.platform,
    ...route,
    title: article.title,
    candidates: article.candidates,
    brief: article.brief,
    images: article.images.length,
    preview: path.join(out, 'preview.html'),
    manifest: path.join(out, 'manifest.json'),
    ...(packet ? { native: path.join(out, 'native.json') } : {}),
  };
}

export function loadRun(dir, profile, id) {
  need(/^[a-f0-9]{24}$/.test(id), 'RUN_ID_REQUIRED', '请传 build 输出的 --id，不能用标题或平台 ID 代替。');
  const out = folder(path.join(folder(path.join(dir, 'runs')), id));
  const m = readJSON(path.join(out, 'manifest.json'));
  need(
    fingerprint(m) === id &&
      m.version === 1 &&
      m.account === profile.key &&
      m.platform === profile.platform &&
      m.mode === ledger(dir).mode,
    'RUN_MISMATCH',
    '核对版本、原账号、目录和稿件 ID。',
  );
  const assets = new Map();
  for (const [name, hash] of Object.entries(m.files)) {
    need(
      /^(?:cover\.png|article\.(?:html|txt)|preview\.html|image-\d+\.(?:png|jpg))$/.test(name),
      'INVALID_ASSET',
      '请核对清单。',
    );
    const bytes = read(path.join(out, name));
    need(sha(bytes) === hash, 'ASSET_CHANGED', '快照已改变；请核对备份，不要修改成品或重发。');
    assets.set(name, bytes);
  }
  return { id, manifest: m, assets };
}
