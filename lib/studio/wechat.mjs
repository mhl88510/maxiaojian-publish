import { parseFragment, serialize } from 'parse5';
import { need, StudioError, sha, norm } from './store.mjs';

export function credentials(profile, env = process.env) {
  const { envPrefix } = profile;
  const appid = env[envPrefix + '_APP_ID'],
    secret = env[envPrefix + '_APP_SECRET'];
  need(
    /^wx[a-f0-9]{16}$/i.test(appid || '') && /^[a-zA-Z0-9_-]{16,128}$/.test(secret || ''),
    'CREDENTIALS_REQUIRED',
    '只在本机环境设置 ' + envPrefix + '_APP_ID 和 ' + envPrefix + '_APP_SECRET，核对格式后运行 doctor。',
  );
  return { appid, secret, pin: sha(appid) };
}

const tips = {
  40164: '确认该 AppID 的出口 IP 白名单，修好后再查原任务。',
  48001: '请核实本账号的接口权限与认证状态。',
  40001: '检查同一账号的凭据或令牌状态，先回读再决定下一步。',
  40007: '素材 ID 无效，请确认账号和远端素材状态。',
  45009: '调用超限；停止请求，稍后仅回读原任务。',
};
const apiHost = 'https://api.weixin.qq.com';
export async function connect({ appid, secret }, fetcher = globalThis.fetch) {
  let token;
  async function post(route, payload, upload = false) {
    const url = new URL(route, apiHost);
    if (token) url.searchParams.set('access_token', token);
    let result;
    try {
      const r = await fetcher(url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
        headers: upload ? {} : { 'content-type': 'application/json; charset=utf-8' },
        body: upload ? payload : JSON.stringify(payload),
      });
      if (!r.ok) throw Error();
      result = await r.json();
      if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error();
    } catch {
      throw new StudioError(
        'TRANSPORT_UNKNOWN',
        route + ' 未收到可确认的响应。请检查 history；未知写入不能重试。',
      );
    }
    if (result.errcode !== undefined && result.errcode !== 0) {
      const code = result.errcode;
      need(Number.isSafeInteger(code), 'INVALID_RESPONSE', '无法识别平台状态，请先对账。');
      const error = new StudioError(
        'WECHAT_' + code,
        route + '：' + (tips[code] || '接口拒绝或状态不明；核对权限、内容和原任务。'),
      );
      // Only explicit, non-transient input/permission failures can be retried.
      error.rejected = [40001, 40007, 40013, 40014, 40097, 40125, 40164, 42001, 45009, 48001].includes(
        code,
      );
      throw error;
    }
    return result;
  }
  const auth = await post('/cgi-bin/stable_token', {
    grant_type: 'client_credential',
    appid,
    secret,
    force_refresh: false,
  });
  need(
    typeof auth.access_token === 'string' && auth.access_token,
    'TOKEN_MISSING',
    '核对接口返回和账号权限。',
  );
  token = auth.access_token;
  return {
    async checkTitles(title, includeDrafts) {
      for (const kind of includeDrafts ? ['freepublish', 'draft'] : ['freepublish']) {
        let total,
          offset = 0;
        const ids = new Set();
        do {
          const r = await post('/cgi-bin/' + kind + '/batchget', { offset, count: 20, no_content: 1 });
          total ??= r.total_count;
          const items = r.item ?? (total === 0 ? [] : null);
          need(
            Number.isSafeInteger(total) &&
              total >= 0 &&
              total === r.total_count &&
              Array.isArray(items) &&
              offset + items.length <= total &&
              (items.length || !total) &&
              (r.item_count === undefined || r.item_count === items.length),
            'INCOMPLETE_INVENTORY',
            '无法取得完整库存，请稍后复核，不能推断没有重名。',
          );
          for (const item of items) {
            const id = kind === 'draft' ? item?.media_id : item?.article_id;
            const news = item?.content?.news_item;
            need(
              id &&
                !ids.has(id) &&
                Array.isArray(news) &&
                news.length &&
                news.every((x) => typeof x?.title === 'string'),
              'INCOMPLETE_INVENTORY',
              '列表分页重复或缺少标题。',
            );
            ids.add(id);
            need(
              !news.some((x) => norm(x.title) === norm(title)),
              'REMOTE_COLLISION',
              '原账号的草稿或已发库存有同名作品，请核对原 ID。',
            );
          }
          offset += items.length;
        } while (offset < total);
      }
    },
    async upload(name, bytes) {
      const cover = name === 'cover.png';
      const form = new FormData();
      form.append(
        'media',
        new Blob([bytes], { type: name.endsWith('.png') ? 'image/png' : 'image/jpeg' }),
        name,
      );
      const r = await post(
        cover ? '/cgi-bin/material/add_material?type=image' : '/cgi-bin/media/uploadimg',
        form,
        true,
      );
      if (cover) return remoteId(r.media_id);
      need(
        typeof r.url === 'string' &&
          /^https?:\/\/(?:[a-z0-9-]+\.)*(?:qpic\.cn|qlogo\.cn|weixin\.qq\.com)\/[\w%?=./&+_-]+$/i.test(
            r.url,
          ),
        'IMAGE_URL_INVALID',
        '未取得可核验的微信图片地址。',
      );
      return r.url;
    },
    async add(article) {
      return remoteId((await post('/cgi-bin/draft/add', { articles: [article] })).media_id);
    },
    draft: (media_id) => post('/cgi-bin/draft/get', { media_id }),
    async deleteDraft(media_id) {
      const r = await post('/cgi-bin/draft/delete', { media_id });
      need(r.errcode === 0, 'INVALID_RESPONSE', '没有明确的删除回执；不要重删，请核对原草稿。');
    },
    async submit(media_id) {
      const id = (await post('/cgi-bin/freepublish/submit', { media_id })).publish_id;
      return Number.isSafeInteger(id) && id > 0 ? id : remoteId(id);
    },
    status: (publish_id) => post('/cgi-bin/freepublish/get', { publish_id }),
    article: (article_id) => post('/cgi-bin/freepublish/getarticle', { article_id }),
    stats: (kind, date) => post('/datacube/getarticle' + kind, { begin_date: date, end_date: date }),
  };
}

export function remoteId(id) {
  need(
    typeof id === 'string' && /^[\w=-]{1,256}$/.test(id),
    'REMOTE_ID_MISSING',
    '未得到明确的平台 ID，请检查原任务。',
  );
  return id;
}
export function payload({ manifest: m, assets }, uploaded) {
  const root = parseFragment(assets.get('article.html').toString());
  let index = 0;
  function visit(node) {
    if (node.tagName === 'img') {
      const src = node.attrs.find((a) => a.name === 'src');
      need(
        src && m.images[index++]?.src === src.value && uploaded[src.value],
        'IMAGE_ORDER_MISMATCH',
        '核对预览、图序和素材回执。',
      );
      src.value = uploaded[src.value];
    }
    node.childNodes?.forEach(visit);
  }
  visit(root);
  need(index === m.images.length, 'IMAGE_COUNT_MISMATCH', '请核对图数。');
  return {
    article_type: 'news',
    title: m.title,
    author: m.author,
    digest: m.digest,
    content: serialize(root),
    thumb_media_id: uploaded['cover.png'],
    need_open_comment: 0,
    only_fans_can_comment: 0,
  };
}

// Compare parsed HTML rather than raw attribute order or entity spelling.
function canonical(html, draftReadback = false) {
  const root = parseFragment(html);
  function visit(node) {
    // Reverse only the rendition seen on draft/get. Never discard a competing src.
    if (draftReadback && node.tagName === 'img' && !node.attrs.some((a) => a.name === 'src')) {
      const lazy = node.attrs.find((a) => a.name === 'data-src');
      const image = lazy?.value.match(
        /^https:\/\/mmecoa\.qpic\.cn\/sz_mmecoa_png\/([\w-]+)\/640\?from=appmsg$/,
      );
      if (image) {
        lazy.name = 'src';
        lazy.value = 'http://mmecoa.qpic.cn/sz_mmecoa_png/' + image[1] + '/0?from=appmsg';
      }
    }
    node.attrs?.sort((a, b) => a.name.localeCompare(b.name));
    node.childNodes?.forEach(visit);
  }
  visit(root);
  return serialize(root).trim();
}
export function matchArticle(response, expected, { draft = false } = {}) {
  const a = response.news_item?.[0];
  const content = typeof a?.content === 'string' ? canonical(a.content, draft) : null;
  need(
    Array.isArray(response.news_item) &&
      response.news_item.length === 1 &&
      a &&
      ['title', 'author', 'digest', 'thumb_media_id'].every((k) => a[k] === expected[k]) &&
      !a.content_source_url &&
      [a.need_open_comment, a.only_fans_can_comment].every((v) => v == null || v === 0 || v === false) &&
      content === canonical(expected.content),
    'CONTENT_MISMATCH',
    '远端篇数、标题、署名、摘要、封面或正文（含图序）不匹配。请人工核对，不提交。',
  );
  return sha(content);
}
