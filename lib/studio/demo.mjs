import path from 'node:path';
import { init, account, create, read, readJSON, need, ledger } from './store.mjs';
import { build } from './build.mjs';
import { workflow } from './workflow.mjs';
import { recommend } from './learning.mjs';

// In-memory HTTP boundary. No server, endpoint override, token file or real account.
export function fixture(row) {
  let article;
  const trace = [];
  const routes = {
    stable_token: () => ({ access_token: 'demo-only' }),
    batchget: () => ({ total_count: 0, item: [] }),
    add_material: () => ({ media_id: 'cover-' + row.msgid }),
    uploadimg: () => ({ url: 'https://mmbiz.qpic.cn/demo/' + trace.length }),
    add: (body) => {
      article = body.articles[0];
      return { media_id: 'draft-' + row.msgid };
    },
    'draft/get': () => (article ? { news_item: [article] } : { errcode: 40007 }),
    'draft/delete': () => {
      article = undefined;
      return { errcode: 0, errmsg: 'ok' };
    },
    submit: () => ({ publish_id: 'pub-' + row.msgid }),
    'freepublish/get': () => ({ publish_status: 0, article_id: 'article-' + row.msgid }),
    getarticle: () => ({ news_item: [article] }),
    getarticletotaldetail: () => ({
      list: [
        { ref_date: row.published, msgid: row.msgid, detail_list: [{ stat_date: row.date, like_user: 3 }] },
      ],
    }),
    getarticleread: () => ({
      list: [
        {
          ref_date: row.date,
          msgid: row.msgid,
          title: article.title,
          detail: { read_user: row.readUsers },
        },
      ],
    }),
    getarticleshare: () => ({
      list: [{ ref_date: row.date, msgid: row.msgid, detail: { share_user: row.shareUsers } }],
    }),
  };
  return {
    trace,
    env: { NOTES_APP_ID: 'wx' + '0'.repeat(16), NOTES_APP_SECRET: 'x'.repeat(32) },
    async fetch(url, options) {
      const route = url.pathname.split('/').slice(2).join('/');
      const method = routes[route] || routes[route.split('/').at(-1)];
      trace.push(route);
      need(method, 'DEMO_ROUTE', '演示未实现该请求。');
      return Response.json(
        method(typeof options.body === 'string' ? JSON.parse(options.body) : options.body),
      );
    },
  };
}

export async function demo(dir) {
  init(dir, true);
  const profile = account(dir, 'notes');
  const rows = readJSON(new URL('../../examples/history.json', import.meta.url));
  const sample = read(path.join(dir, 'article.md')).toString();
  const runs = [];
  for (const [i, row] of rows.entries()) {
    const file = path.join(dir, 'demo-' + i + '.md');
    // Each example is a distinct work, not the same article re-submitted.
    const text =
      i === 0
        ? sample
        : '---\ntitle: ' +
          row.title +
          '\ntopic: ' +
          row.topic +
          '\ncolumn: ' +
          row.column +
          '\n---\n\n' +
          [
            '',
            '记录一天里直射光落下的时间，试着移动一盆薄荷。',
            '找一只握起来顺手、加水后也能提稳的壶。',
            '把两种育苗盘放在同一扇窗前，分别记录每天的变化。',
          ][i];
    create(file, text);
    const result = await build(dir, profile, file);
    const fake = fixture(row);
    const send = (op) =>
      workflow(
        dir,
        profile,
        op,
        {
          id: result.id,
          execute: true,
          confirmRights: true,
          live: true,
          msgid: row.msgid,
          published: row.published,
          date: row.date,
          confirmMatch: true,
          detail: true,
        },
        fake,
      );
    const states = [];
    for (const op of ['draft', 'publish', 'status', 'metrics']) states.push((await send(op)).status);
    runs.push({ id: result.id, preview: result.preview, states, trace: fake.trace });
  }
  return {
    status: 'SIMULATED',
    network: false,
    dir,
    runs,
    recommendations: recommend(ledger(dir), profile),
  };
}
