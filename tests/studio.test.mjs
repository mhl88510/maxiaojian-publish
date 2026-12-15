import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { account, init, ledger, profiles, readJSON, transaction } from '../lib/studio/store.mjs';
import { build, loadRun } from '../lib/studio/build.mjs';
import { editorial, render } from '../lib/studio/editor.mjs';
import { packagePublicLinkIssues } from '../lib/wrapper/public-link-policy.mjs';
import { workflow } from '../lib/studio/workflow.mjs';
import { demo, fixture } from '../lib/studio/demo.mjs';
import { runSchoolPublisher } from '../core/run-school-publisher.mjs';

const sample = readJSON(new URL('../examples/history.json', import.meta.url))[0];
const cli = fileURLToPath(new URL('../bin/maxiaojian-publish.mjs', import.meta.url));
function temp(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return path.join(root, 'private');
}
function local(t) {
  const dir = temp(t);
  init(dir, true);
  return { dir, p: account(dir, 'notes'), file: path.join(dir, 'article.md') };
}
async function setup(t, transform, src) {
  const { dir, p, file } = local(t);
  if (src) fs.writeFileSync(file, src);
  const { id } = await build(dir, p, file);
  const fake = fixture(sample);
  const original = fake.fetch;
  const requests = [];
  fake.fetch = async (url, options) => {
    const route = url.pathname.split('/').slice(2).join('/');
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
    requests.push({ route, body, host: url.hostname });
    const response = await original(url, options);
    if (!transform) return response;
    return Response.json(await transform(route, await response.json(), body));
  };
  const send = (op, o = {}) =>
    workflow(dir, p, op, { id, live: true, execute: true, confirmRights: true, ...o }, fake);
  return { dir, id, p, file, fake, send, requests, job: () => ledger(dir).jobs[0] };
}
const code = (code) => ({ code });
const content = (file) => fs.readFileSync(file, 'utf8');

test('init never overwrites; rejects secrets, unknown fields and duplicate credential prefixes', (t) => {
  const { dir } = local(t);
  assert.throws(() => init(dir), code('DIRECTORY_EXISTS'));
  const file = path.join(dir, 'profiles.json');
  const config = readJSON(file);
  config.accounts[0].secret = 'not-a-secret';
  fs.writeFileSync(file, JSON.stringify(config));
  assert.throws(() => profiles(dir), code('INVALID_PROFILES'));
  delete config.accounts[0].secret;
  config.accounts[1].envPrefix = 'NOTES';
  fs.writeFileSync(file, JSON.stringify(config));
  assert.throws(() => profiles(dir), code('DUPLICATE_PROFILE'));
});

test('same Markdown, two profiles, real PNG and different CSS, title, column and brief', async (t) => {
  const { dir, p, file } = local(t);
  const first = await build(dir, p, file),
    second = await build(dir, account(dir, 'lab'), file);
  const a = loadRun(dir, p, first.id);
  const b = loadRun(dir, account(dir, 'lab'), second.id);
  for (const key of ['title', 'author', 'brief', 'column', 'theme', 'color', 'audience', 'tone'])
    assert.notEqual(a.manifest[key], b.manifest[key]);
  assert.match(a.assets.get('article.html').toString(), /border-left:5px/);
  assert.match(b.assets.get('article.html').toString(), /border-bottom:2px/);
  assert.notDeepEqual(a.assets.get('cover.png'), b.assets.get('cover.png'));
  const info = await sharp(a.assets.get('cover.png')).metadata();
  assert.deepEqual([info.format, info.width, info.height], ['png', 1200, 510]);
  assert.equal(first.id, (await build(dir, p, file)).id);
  assert.throws(() => loadRun(dir, p, second.id), code('RUN_MISMATCH'));
  assert.match(content(first.preview), /Content-Security-Policy/);
});

test('explicit title, author, tone, theme, column and cover; image order and anchors', async (t) => {
  const { p, dir, file } = local(t);
  const jpg = await sharp({ create: { width: 60, height: 40, channels: 3, background: 'red' } })
    .jpeg()
    .toBuffer();
  fs.writeFileSync(path.join(dir, 'photo.jpg'), jpg);
  const src =
    '---\ntitle: 固定标题\ncolumn: 工具箱\ncolor: "#543210"\nauthor: 小屋\ntone: practical\ntheme: journal\ncover: photo.jpg\n---\n第一段\n\n![原图](photo.jpg)\n\n第二段\n\n![示意](card)';
  const { article: a, assets } = await render(src, file, p);
  assert.deepEqual(
    [a.title, a.author, a.tone, a.cover, a.column],
    ['固定标题', '小屋', 'practical', 'local', '工具箱'],
  );
  assert.deepEqual(
    a.images.map((x) => x.after),
    ['第一段', '第二段'],
  );
  assert.match(assets.get('article.html').toString(), /#543210/);
  assert.equal((await sharp(assets.get('image-1.jpg')).metadata()).format, 'jpeg');
  assert.equal(editorial('# Existing\n\nHi', p).title, 'Existing');
  assert.match(editorial('First sentence。', p).title, /First sentence/);
  assert.throws(() => editorial('---\ntitleMode: keep\n---\nHi', p), code('INVALID_TITLE'));
});

test('no active HTML, remote assets, escaping the source folder or corrupt image bytes', async (t) => {
  const { p, dir, file } = local(t);
  fs.writeFileSync(path.join(dir, 'bad.jpg'), 'fake');
  fs.writeFileSync(path.join(dir, '..', 'escape.jpg'), 'fake');
  for (const [bad, c] of [
    ['<script>alert(1)</script>', 'UNSUPPORTED_MARKDOWN'],
    ['[link](https://example.org)', 'UNSUPPORTED_MARKDOWN'],
    ['![x](https://example.org/b.jpg)', 'LOCAL_IMAGE_ONLY'],
    ['![x](../escape.jpg)', 'INVALID_IMAGE_PATH_OR_SIZE'],
    ['![x](bad.jpg)', 'INVALID_IMAGE'],
    ['![x](absent.jpg)', 'IMAGE_MISSING'],
    ['---\ntitle: Bad', 'UNCLOSED_METADATA'],
  ]) {
    await assert.rejects(render(bad + '\n\nText', file, p), code(c));
  }
});
test('complete frontmatter ignored; unclosed, visible title and real links remain checked', (t) => {
  const { file } = local(t);
  const check = (src, title = '标题') => {
    fs.writeFileSync(file, src);
    return packagePublicLinkIssues({ articlePath: file, title, schoolAccount: { platform: 'zhihu' } });
  };
  const front = '---\nsource_file: demo.example.org\n';
  assert.deepEqual(check(front + '---\nFine'), []);
  assert.equal(check(front + 'Fine').length, 1);
  assert.equal(check(front + '---\nhttps://example.org').length, 1);
  assert.equal(check(front + '---\nFine', 'https://example.org').length, 1);
});
test('native text export reaches original adapter; unsupported inline export never drops images silently', async (t) => {
  const { dir, file } = local(t);
  const p = account(dir, 'column');
  assert.equal((await build(dir, p, file)).route, 'manual');
  const result = await build(dir, p, path.join(dir, 'native.md'));
  const pkg = readJSON(result.native);
  assert.equal(pkg.schoolAccount.accountKey, p.key);
  assert.equal(pkg.backend, 'ego_article');
  assert.equal(pkg.body.includes('---'), false);
  const accountRow = {
    key: p.key,
    name: 'Sample',
    id: '000001',
    ego: {
      profileId: 'fixture',
      taskSpaceId: 1,
      taskSpaceName: 'Fixture',
      pageLabel: 'p1',
      targetId: 'fixture-target',
    },
  };
  let calls = 0;
  const r = await runSchoolPublisher([result.native, '--action', 'publish', '--execute'], {
    stateBase: path.join(dir, 'jobs'),
    matrix: { platforms: { toutiao: { accounts: [accountRow] } } },
    runNativeArticle: async () => {
      calls++;
      return { ok: true, status: 'SUBMITTED', publicationPerformed: false };
    },
  });
  assert.equal(r.status, 'SUBMITTED');
  assert.equal(calls, 1);
  const sohu = await build(dir, { ...p, platform: 'sohu' }, file);
  assert.equal(readJSON(sohu.native).inlineImages[0].position.kind, 'after_paragraph');
});

test('CLI demo is isolated, history is scoped, no implicit live call or duplicate options', async (t) => {
  const dir = temp(t);
  const result = await demo(dir);
  assert.equal(result.recommendations.samples, 4);
  assert.equal(result.network, false);
  const id = result.runs[0].id;
  const invoke = (args) =>
    spawnSync(process.execPath, [cli, 'studio', ...args, '--dir', dir], { encoding: 'utf8' });
  assert.equal(JSON.parse(invoke(['history', '--account', 'lab']).stdout).jobs.length, 0);
  assert.equal(
    JSON.parse(invoke(['status', '--id', id, '--account', 'notes', '--live']).stderr).code,
    'MODE_MISMATCH',
  );
  assert.equal(
    JSON.parse(invoke(['build', '--account', 'lab', '--account', 'notes']).stderr).code,
    'INVALID_OPTION',
  );
  assert.equal(JSON.parse(invoke(['init']).stderr).code, 'DIRECTORY_EXISTS');
});

test('dry-run, rights, declaration, integrity and busy checks before network', async (t) => {
  const { dir, id, p, fake, send } = await setup(t);
  assert.equal((await send('draft', { execute: false })).status, 'DRY_RUN');
  await assert.rejects(send('draft', { confirmRights: false }), code('RIGHTS_REQUIRED'));
  const original = { ...p, requireOriginal: true };
  await assert.rejects(workflow(dir, original, 'draft', { id }, fake), code('PROFILE_CHANGED'));
  const revised = await build(dir, original, path.join(dir, 'article.md'));
  await assert.rejects(
    workflow(dir, original, 'draft', { id: revised.id }, fake),
    code('ORIGINALITY_UNAVAILABLE'),
  );
  await transaction(dir, async () => assert.rejects(send('draft'), code('BUSY')));
  fs.appendFileSync(path.join(dir, 'runs', id, 'cover.png'), 'changed');
  await assert.rejects(send('draft'), code('ASSET_CHANGED'));
  assert.deepEqual(fake.trace, []);
});

test('HTTP contract: exact payload & upload order, two separate writes, repeat reads, metrics and no secrets', async (t) => {
  const { dir, send, requests, fake, job } = await setup(t);
  assert.equal((await send('draft')).status, 'DRAFT_VERIFIED');
  assert.deepEqual(fake.trace, [
    'stable_token',
    'freepublish/batchget',
    'draft/batchget',
    'material/add_material',
    'media/uploadimg',
    'draft/add',
    'draft/get',
  ]);
  const find = (name) => requests.find((x) => x.route === name).body;
  const [article] = find('draft/add').articles;
  assert.match(article.content, /src="https:\/\/mmbiz\.qpic\.cn\/demo/);
  assert.equal(article.thumb_media_id, 'cover-' + sample.msgid);
  assert.equal(find('media/uploadimg').get('media').type, 'image/png');
  assert.equal(find('material/add_material').get('media').name, 'cover.png');
  assert.equal(find('draft/get').media_id, job().mediaId);
  await assert.rejects(send('draft'), code('DRAFT_EXISTS'));
  assert.equal((await send('publish')).status, 'SUBMITTED');
  assert.equal(find('freepublish/submit').media_id, job().mediaId);
  await assert.rejects(send('publish'), code('NOT_READY'));
  assert.equal((await send('status')).status, 'PUBLISHED');
  assert.equal(find('freepublish/get').publish_id, job().publishId);
  assert.equal(find('freepublish/getarticle').article_id, job().articleId);
  const o = { ...sample, confirmMatch: true };
  assert.equal((await send('inventory', o)).rows[0].msgid, sample.msgid);
  assert.equal((await send('metrics', o)).entry.readUsers, 160);
  assert.equal((await send('metrics', o)).status, 'UNCHANGED');
  assert.equal(ledger(dir).observations.length, 1);
  assert.ok(requests.every((x) => x.host === 'api.weixin.qq.com'));
  const stored = content(path.join(dir, 'ledger.json'));
  for (const secret of [...Object.values(fake.env), 'demo-only', 'access_token'])
    assert.ok(!stored.includes(secret));
});
test('numeric publish ID survives without type coercion; pending and failure are not publication', async (t) => {
  let state = 1;
  const { send, requests } = await setup(t, (route, r) =>
    route === 'freepublish/submit'
      ? { publish_id: 123 }
      : route === 'freepublish/get'
        ? { publish_id: 123, publish_status: state }
        : r,
  );
  await send('draft');
  await send('publish');
  assert.equal((await send('status')).status, 'PROCESSING');
  assert.equal(requests.at(-1).body.publish_id, 123);
  state = 4;
  assert.equal((await send('status')).status, 'REVIEW_FAILED');
  await assert.rejects(send('metrics'), code('NOT_PUBLISHED'));
  await assert.rejects(send('publish'), code('NOT_READY'));
});
test('profile rebinding, modified title and changed image order/content block submission', async (t) => {
  let change = '';
  const { send, fake } = await setup(t, (route, r) => {
    if (route === 'draft/get' && change) r.news_item[0][change] += 'drift';
    return r;
  });
  await send('draft');
  for (change of ['title', 'content', 'thumb_media_id'])
    await assert.rejects(send('publish'), code('CONTENT_MISMATCH'));
  fake.env.NOTES_APP_ID = 'wx' + '1'.repeat(16);
  await assert.rejects(send('publish'), code('ACCOUNT_CHANGED'));
  assert.ok(!fake.trace.includes('freepublish/submit'));
});
test('pagination, normalization and incomplete inventory stop before the first upload', async (t) => {
  let incomplete = true;
  const { send, fake, dir } = await setup(
    t,
    (route, r, body) =>
      route !== 'freepublish/batchget'
        ? r
        : {
            total_count: 2,
            item:
              body.offset === 0
                ? [{ article_id: 'one', content: { news_item: [{ title: 'other' }] } }]
                : incomplete
                  ? []
                  : [{ article_id: 'two', content: { news_item: [{ title: 'A B。' }] } }],
          },
    '---\ntitle: ＡＢ！\n---\ntext',
  );
  await assert.rejects(send('draft'), code('INCOMPLETE_INVENTORY'));
  incomplete = false;
  await assert.rejects(send('draft'), code('REMOTE_COLLISION'));
  assert.equal(ledger(dir).jobs.length, 0);
  assert.ok(!fake.trace.includes('material/add_material'));
});
test('40164 is redacted, claim-free and recoverable', async (t) => {
  let blocked = true;
  const { send, dir } = await setup(t, (route, r) =>
    blocked ? { errcode: 40164, errmsg: 'private-answer' } : r,
  );
  await assert.rejects(
    send('draft'),
    (e) => e.code === 'WECHAT_40164' && !JSON.stringify(e).includes('private-answer'),
  );
  assert.equal(ledger(dir).jobs.length, 0);
  blocked = false;
  assert.equal((await send('draft')).status, 'DRAFT_VERIFIED');
});
test('lost draft/add response can only be reconciled by matching the original draft', async (t) => {
  const { send, job, fake } = await setup(t, (route, r) => {
    if (route === 'draft/add') throw Error('contains secrets');
    return r;
  });
  await assert.rejects(send('draft'), code('TRANSPORT_UNKNOWN'));
  assert.equal(job().pending, 'draft/add');
  await assert.rejects(send('draft'), code('UNKNOWN_NO_RETRY'));
  await assert.rejects(send('status'), code('NO_REMOTE_ID'));
  assert.equal((await send('status', { mediaId: 'known-id' })).status, 'DRAFT_VERIFIED');
  assert.equal(fake.trace.filter((x) => x === 'draft/add').length, 1);
});
test('lost publish response locks out resubmission; recovery validates published body', async (t) => {
  let changed = true;
  const { send, fake, job } = await setup(t, (route, r) => {
    if (route === 'freepublish/submit') throw Error('timeout');
    if (route === 'freepublish/getarticle' && changed) r.news_item[0].content = 'wrong';
    return r;
  });
  await send('draft');
  await assert.rejects(send('publish'), code('TRANSPORT_UNKNOWN'));
  await assert.rejects(send('publish'), code('UNKNOWN_NO_RETRY'));
  await assert.rejects(send('status', { publishId: 'known' }), code('CONTENT_MISMATCH'));
  assert.equal(job().pending, 'freepublish/submit');
  changed = false;
  assert.equal((await send('status', { publishId: 'known' })).status, 'PUBLISHED');
  assert.equal(fake.trace.filter((x) => x === 'freepublish/submit').length, 1);
});
test('readback failure after accepted draft preserves ID, no new upload', async (t) => {
  let lost = true;
  const { send, job, fake } = await setup(t, (route, r) => {
    if (route === 'draft/get' && lost) throw Error();
    return r;
  });
  await assert.rejects(send('draft'), code('TRANSPORT_UNKNOWN'));
  assert.ok(job().mediaId);
  await assert.rejects(send('draft'), code('DRAFT_EXISTS'));
  lost = false;
  assert.equal((await send('status')).status, 'DRAFT_VERIFIED');
  assert.equal(fake.trace.filter((x) => x === 'material/add_material').length, 1);
});

test('public CLI parser: live-mode workspace with intercepted fetch from init through ranking', async (t) => {
  const { studio } = await import('../lib/studio/cli.mjs');
  const dir = temp(t);
  const samples = readJSON(new URL('../examples/history.json', import.meta.url));
  const original = {
    log: console.log,
    error: console.error,
    fetch: globalThis.fetch,
    exitCode: process.exitCode,
  };
  const saved = new Map();
  for (const [k, v] of Object.entries(fixture(sample).env)) {
    saved.set(k, process.env[k]);
    process.env[k] = v;
  }
  let http;
  globalThis.fetch = (...args) => http.fetch(...args);
  t.after(() => {
    console.log = original.log;
    console.error = original.error;
    globalThis.fetch = original.fetch;
    process.exitCode = original.exitCode;
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  async function invoke(cmd, ...args) {
    let output;
    console.log = console.error = (text) => {
      output = JSON.parse(text);
    };
    try {
      await studio([cmd, '--dir', dir, ...args]);
    } finally {
      console.log = original.log;
      console.error = original.error;
    }
    assert.equal(output?.ok, true, output?.code);
    return output;
  }
  await invoke('init');
  assert.equal((await invoke('doctor')).profiles[0].state, 'LOCAL_FORMAT_OK');
  const target = ['--account', 'notes'];
  for (const row of samples) {
    http = fixture(row);
    const md = [
      '---',
      'title: ' + row.title,
      'column: ' + row.column,
      'topic: ' + row.topic,
      '---',
      '正文：' + row.topic,
      '',
      '![观察](card)',
    ].join('\n');
    fs.writeFileSync(path.join(dir, 'article.md'), md);
    const { id } = await invoke('build', ...target);
    const args = [...target, '--id', id];
    assert.equal((await invoke('draft', ...args)).status, 'DRY_RUN');
    assert.equal(http.trace.length, 0);
    assert.equal(
      (await invoke('draft', ...args, '--execute', '--confirm-rights')).status,
      'DRAFT_VERIFIED',
    );
    assert.equal((await invoke('publish', ...args, '--execute', '--confirm-rights')).status, 'SUBMITTED');
    assert.equal((await invoke('status', ...args, '--live')).status, 'PUBLISHED');
    const entry = (
      await invoke(
        'metrics',
        ...args,
        '--msgid',
        row.msgid,
        '--date',
        row.date,
        '--published',
        row.published,
        '--live',
        '--confirm-match',
        '--detail',
      )
    ).entry;
    assert.equal(entry.readUsers, row.readUsers);
    assert.equal(entry.detail.likeUsers, 3);
  }
  assert.equal((await invoke('recommend', ...target)).ideas.length, 2);
  assert.equal((await invoke('history', ...target)).observations.length, 4);

  http = fixture({ msgid: 'disposable' });
  fs.writeFileSync(path.join(dir, 'article.md'), '# Disposable draft\n\nInternal test only.');
  const { id } = await invoke('build', ...target);
  const args = [...target, '--id', id];
  const { mediaId } = await invoke('draft', ...args, '--execute', '--confirm-rights');
  const remove = [...args, '--media-id', mediaId];
  assert.equal((await invoke('delete-draft', ...remove)).status, 'DRY_RUN');
  assert.equal(
    (await invoke('delete-draft', ...remove, '--execute', '--confirm-delete')).status,
    'DRAFT_DELETED',
  );
  assert.equal(http.trace.filter((x) => x === 'draft/delete').length, 1);
});

test('known upload rejection reuses cover; uncertain upload is never retried', async (t) => {
  let failure = 'denied';
  const { send, job, fake } = await setup(t, (route, r) => {
    if (route !== 'media/uploadimg') return r;
    if (failure === 'denied') return { errcode: 48001 };
    throw Error('timeout');
  });
  await assert.rejects(send('draft'), code('WECHAT_48001'));
  assert.equal(job().pending, null);
  failure = 'unknown';
  await assert.rejects(send('draft'), code('TRANSPORT_UNKNOWN'));
  await assert.rejects(send('draft'), code('UNKNOWN_NO_RETRY'));
  assert.equal(fake.trace.filter((x) => x === 'material/add_material').length, 1);
  assert.equal(fake.trace.filter((x) => x === 'media/uploadimg').length, 2);
  assert.ok(!fake.trace.includes('draft/add'));
});

test('command help distinguishes required correlation, optional recovery IDs and dry-run', () => {
  const h = spawnSync(process.execPath, [cli, 'studio', '--help'], { encoding: 'utf8' });
  assert.equal(h.status, 0);
  assert.match(h.stdout, /delete-draft +--account <值> --id <值> --media-id <值> .*confirm-delete/);
  assert.match(h.stdout, /status +--account .*\[--media-id <值>\] \[--publish-id <值>\]/);
  assert.match(h.stdout, /metrics .*--msgid <值> --confirm-match \[--detail\]/);
  assert.match(h.stdout, /build +--account <值> \[--file <值>\]/);
});

test('delete-draft requires the verified local ID, confirmation and unchanged account before network', async (t) => {
  const { send, fake } = await setup(t);
  const { mediaId } = await send('draft');
  const options = { mediaId, confirmDelete: true };
  const before = fake.trace.length;
  assert.equal((await send('delete-draft', { ...options, execute: false })).status, 'DRY_RUN');
  await assert.rejects(send('delete-draft', { mediaId }), code('DELETE_CONFIRMATION_REQUIRED'));
  for (const wrong of [undefined, 'another-id'])
    await assert.rejects(
      send('delete-draft', { ...options, mediaId: wrong }),
      code('DRAFT_ID_MISMATCH'),
    );
  fake.env.NOTES_APP_ID = 'wx' + '2'.repeat(16);
  await assert.rejects(send('delete-draft', options), code('ACCOUNT_CHANGED'));
  assert.equal(fake.trace.length, before);
});

test('delete-draft reads the same draft before and after one deletion; terminal state blocks writes', async (t) => {
  const { send, job, fake, requests } = await setup(t);
  const { mediaId } = await send('draft');
  const options = { mediaId, confirmDelete: true };
  const result = await send('delete-draft', options);
  assert.equal(result.status, 'DRAFT_DELETED');
  assert.equal(result.deletionCheck.code, 'WECHAT_40007');
  assert.equal(job().mediaId, mediaId);
  assert.equal(job().pending, null);
  assert.deepEqual(fake.trace.slice(-4), ['stable_token', 'draft/get', 'draft/delete', 'draft/get']);
  for (const { body } of requests.slice(-3)) assert.deepEqual(body, { media_id: mediaId });
  assert.equal((await send('status')).status, 'DRAFT_DELETED');
  await assert.rejects(send('delete-draft', options), code('NOT_READY'));
  await assert.rejects(send('draft'), code('DRAFT_EXISTS'));
  await assert.rejects(send('publish'), code('NOT_READY'));
  assert.equal(fake.trace.filter((x) => x === 'draft/delete').length, 1);
  assert.ok(!fake.trace.includes('freepublish/submit'));
});

test('delete-draft refuses changed, recovered or already submitted drafts', async (t) => {
  let change = false;
  const { send, fake } = await setup(t, (route, r) => {
    if (route === 'draft/get' && change) r.news_item[0].content += 'edited';
    return r;
  });
  const { mediaId } = await send('draft');
  const options = { mediaId, confirmDelete: true };
  change = true;
  await assert.rejects(send('delete-draft', options), code('CONTENT_MISMATCH'));
  change = false;
  await send('publish');
  await assert.rejects(send('delete-draft', options), code('NOT_READY'));
  assert.ok(!fake.trace.includes('draft/delete'));

  const lost = await setup(t, (route, r) => {
    if (route === 'draft/add') throw Error();
    return r;
  });
  await assert.rejects(lost.send('draft'), code('TRANSPORT_UNKNOWN'));
  await lost.send('status', { mediaId });
  await assert.rejects(lost.send('delete-draft', options), code('NOT_READY'));
  assert.ok(!lost.fake.trace.includes('draft/delete'));
});

test('missing delete acknowledgement stays pending even when the draft is unreadable', async (t) => {
  const { send, fake, job } = await setup(t, (route, r) => (route === 'draft/delete' ? {} : r));
  const { mediaId } = await send('draft');
  const options = { mediaId, confirmDelete: true };
  await assert.rejects(send('delete-draft', options), code('INVALID_RESPONSE'));
  await assert.rejects(send('status'), code('WECHAT_40007'));
  assert.equal(job().pending, 'draft/delete');
  await assert.rejects(send('delete-draft', options), code('UNKNOWN_NO_RETRY'));
  await assert.rejects(send('publish'), code('UNKNOWN_NO_RETRY'));
  assert.equal(fake.trace.filter((x) => x === 'draft/delete').length, 1);
});

test('delete acknowledgement alone is insufficient; only status can finish delayed readback', async (t) => {
  let after = false;
  let response = { errcode: 48001 };
  const { send, fake, job } = await setup(t, (route, r) => {
    if (route === 'draft/delete') after = true;
    return after && route === 'draft/get' && response ? response : r;
  });
  const { mediaId } = await send('draft');
  const options = { mediaId, confirmDelete: true };
  await assert.rejects(send('delete-draft', options), code('WECHAT_48001'));
  assert.equal(job().status, 'DRAFT_DELETE_ACCEPTED');
  await assert.rejects(send('delete-draft', options), code('NOT_READY'));
  response = { news_item: [{}] };
  await assert.rejects(send('status'), code('DRAFT_STILL_PRESENT'));
  response = null;
  assert.equal((await send('status')).status, 'DRAFT_DELETED');
  assert.equal(fake.trace.filter((x) => x === 'draft/delete').length, 1);
});

test('draft/get accepts the observed lazy PNG rendition with the same image ID and stable hash', async (t) => {
  let lazy = true;
  const { send, job } = await setup(t, (route, r) => {
    if (route === 'media/uploadimg')
      return { url: 'http://mmecoa.qpic.cn/sz_mmecoa_png/example_A/0?from=appmsg' };
    if (route === 'draft/get' && lazy)
      r.news_item[0].content = r.news_item[0].content
        .replace('src="http:', 'data-src="https:')
        .replace('/0?from=appmsg', '/640?from=appmsg');
    return r;
  });
  assert.equal((await send('draft')).status, 'DRAFT_VERIFIED');
  const hash = job().contentHash;
  lazy = false;
  assert.equal((await send('status')).status, 'DRAFT_VERIFIED');
  assert.equal(job().contentHash, hash);
});

test('draft image equivalence rejects substituted IDs, order, host, query, size and competing src', async () => {
  const { matchArticle } = await import('../lib/studio/wechat.mjs');
  const img = (id) => '<img src="http://mmecoa.qpic.cn/sz_mmecoa_png/' + id + '/0?from=appmsg" alt="card">';
  const expected = { title: 'Example', content: img('first') + img('second') };
  const lazy = expected.content
    .replaceAll('src="http:', 'data-src="https:')
    .replaceAll('/0?from=appmsg', '/640?from=appmsg');
  const check = (content, draft = true) =>
    matchArticle({ news_item: [{ ...expected, content }] }, expected, { draft });
  assert.equal(check(lazy), check(expected.content));
  assert.throws(() => check(lazy, false), code('CONTENT_MISMATCH'));
  for (const changed of [
    lazy.replace('first', 'different'),
    lazy.replace(/first|second/g, (id) => (id === 'first' ? 'second' : 'first')),
    lazy.replace('mmecoa.qpic.cn', 'elsewhere.example.org'),
    lazy.replace('appmsg', 'other'),
    lazy.replace('/640', '/641'),
    lazy.replace('data-src', 'src="other" data-src'),
    lazy.replace('card', 'changed'),
    lazy + 'added text',
  ]) assert.throws(() => check(changed), code('CONTENT_MISMATCH'));
});
