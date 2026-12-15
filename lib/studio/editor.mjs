import path from 'node:path';
import { parse } from 'yaml';
import { Marked } from 'marked';
import { parseFragment, serialize } from 'parse5';
import { need, StudioError, norm } from './store.mjs';
import { artwork, localImage, escape } from './art.mjs';

const keys = [
  'title',
  'topic',
  'author',
  'column',
  'tone',
  'titleMode',
  'digest',
  'theme',
  'color',
  'cover',
  'audience',
  'positioning',
];
function split(source) {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const block = normalized.match(/^---[ \t]*\n([\s\S]*?)^---[ \t]*(?:\n|$)/m);
  let meta = {};
  if (/^---[ \t]*\n/.test(normalized)) {
    need(block?.index === 0, 'UNCLOSED_METADATA', '请用独立一行 --- 结束 YAML。');
    try {
      meta = parse(block[1], { maxAliasCount: 0, logLevel: 'error' });
    } catch {
      throw new StudioError('INVALID_METADATA', '检查 YAML 缩进、引号和重复字段。');
    }
    need(
      meta &&
        typeof meta === 'object' &&
        !Array.isArray(meta) &&
        Object.entries(meta).every(
          ([k, v]) =>
            keys.includes(k) && typeof v === 'string' && v.trim() === v && !!v && !/[\x00-\x1f]/.test(v),
        ),
      'INVALID_METADATA',
      '仅接受文档列出的单行字符串字段，不放密钥。',
    );
  }
  const body = (block?.index === 0 ? normalized.slice(block[0].length) : normalized).trim();
  const heading = body.match(/^#\s+([^\n]+)(?:\n|$)/);
  return {
    meta,
    heading: heading?.[1].trim(),
    body: heading ? body.slice(heading[0].length).trim() : body,
  };
}

export function editorial(source, profile) {
  const { meta, heading, body } = split(source);
  const column = meta.column || profile.columns[0];
  const style = { ...profile, ...meta, column };
  need(
    profile.columns.includes(column) &&
      ['friendly', 'analytical', 'practical'].includes(style.tone) &&
      ['paper', 'journal'].includes(style.theme) &&
      /^#[a-fA-F0-9]{6}$/.test(style.color) &&
      [...style.author].length <= 16 &&
      [style.positioning, style.audience].every((x) => [...x].length <= 60),
    'INVALID_STYLE',
    '检查栏目是否属于这个账号、作者长度、主题、口吻和 #RRGGBB 色值。',
  );
  const rgb = style.color
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255);
  const luminance = rgb.reduce(
    (s, x, i) =>
      s + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4),
    0,
  );
  need(luminance < 0.3, 'LOW_CONTRAST', '请选择较深的主题色，例如 #11685a。');
  const base = meta.title || heading;
  const topic =
    meta.topic ||
    base ||
    Array.from(
      body
        .split(/[。！？\n]/)[0]
        .replace(/[*#_>~`]/g, '')
        .trim(),
    )
      .slice(0, 24)
      .join('');
  const mode = meta.titleMode || (base ? 'keep' : 'rewrite');
  need(
    body && norm(topic) && [...topic].length <= 64 && ['keep', 'rewrite'].includes(mode),
    'TEXT_REQUIRED',
    '请提供正文和简短 topic；titleMode 为 keep 或 rewrite。',
  );
  const variants = {
    friendly: ['写给' + style.audience + '：' + topic, topic + '，从哪儿开始？'],
    analytical: [column + '｜' + topic + '：观察与对照', topic + '：哪些条件会改变结论？'],
    practical: [topic + '：动手前的检查清单', '给' + style.audience + '的' + topic + '指南'],
  };
  const candidates = [...new Set([...variants[style.tone], column + '｜' + topic, topic])].filter(
    (x) => [...x].length <= 64,
  );
  const title = mode === 'keep' ? base : candidates[0];
  need(
    title && norm(title) && [...title].length <= 64,
    'INVALID_TITLE',
    '保留模式需要 title 或文首 # 标题，最多 64 字。',
  );
  return { style, body, title, candidates, topic, mode };
}

const md = new Marked({
  walkTokens(token) {
    need(
      !['html', 'link'].includes(token.type) && !token.task,
      'UNSUPPORTED_MARKDOWN',
      '不接受原始 HTML、超链接或任务框；改用普通段落、列表或本地图片。',
    );
  },
});
function styles({ theme, color }) {
  const journal = theme === 'journal';
  const heading =
    'font-size:20px;line-height:1.5;margin:28px 0 12px;color:' +
    color +
    ';' +
    (journal
      ? 'border-bottom:2px solid ' + color + ';padding-bottom:7px'
      : 'border-left:5px solid ' + color + ';padding-left:12px');
  return {
    p: 'font-size:16px;line-height:1.9;margin:14px 0;color:#25333c;letter-spacing:0.4px',
    h1: heading,
    h2: heading,
    h3: heading,
    h4: heading,
    h5: heading,
    h6: heading,
    strong: 'color:' + color,
    em: 'font-style:italic',
    del: 'text-decoration:line-through',
    blockquote: 'background:#f4f6f6;margin:20px 0;padding:4px 18px;border-left:3px solid ' + color,
    img: 'width:100%;height:auto;display:block;margin:22px auto;border-radius:6px',
    pre: 'white-space:pre-wrap;padding:12px;background:#edf1f3',
    code: 'font-family:monospace',
    ol: 'padding-left:24px',
    ul: 'padding-left:24px',
    li: 'line-height:1.85;margin-bottom:6px',
    table: 'width:100%;border-collapse:collapse',
    th: 'color:' + color + ';border:1px solid #ddd;padding:6px',
    td: 'border:1px solid #ddd;padding:6px',
    tr: '',
    thead: '',
    tbody: '',
    hr: 'border:1px solid #ddd',
    br: '',
  };
}

export async function render(source, file, profile) {
  const { style, body, title, candidates, topic, mode } = editorial(source, profile);
  const css = styles(style),
    assets = new Map(),
    images = [],
    paragraphs = [];
  const root = parseFragment(md.parse(body));
  const values = (node) => Object.fromEntries(node.attrs.map((a) => [a.name, a.value]));
  async function visit(node) {
    if (node.nodeName === '#text') return node.value;
    const tag = node.tagName;
    need(Object.hasOwn(css, tag), 'UNSUPPORTED_MARKDOWN', '请使用基础 Markdown。');
    const attrs = values(node);
    node.attrs = css[tag] ? [{ name: 'style', value: css[tag] }] : [];
    if (tag === 'img') {
      const alt = attrs.alt?.trim();
      need(alt && [...alt].length <= 64, 'IMAGE_ALT_REQUIRED', '请给每张图片填写不超过 64 字的说明。');
      const card = attrs.src === 'card';
      let name;
      try {
        name = decodeURIComponent(attrs.src);
      } catch {
        throw new StudioError('INVALID_IMAGE', '检查文件名编码。');
      }
      const bytes = card ? await artwork(alt, style, true) : await localImage(path.dirname(file), name);
      need(bytes.length <= 1024 * 1024, 'INLINE_TOO_LARGE', '压缩正文图后重试（处理后最多 1 MiB）。');
      const src = 'image-' + (images.length + 1) + (card ? '.png' : '.jpg');
      assets.set(src, bytes);
      node.attrs.push({ name: 'src', value: src }, { name: 'alt', value: alt });
      images.push({ src, alt, after: paragraphs.at(-1) || null });
      return '';
    }
    let result = '';
    for (const child of node.childNodes) result += await visit(child);
    return result + (['li', 'br', 'td', 'th', 'p'].includes(tag) ? '\n' : '');
  }
  for (const node of root.childNodes) {
    const text = (await visit(node)).trim();
    if (text) paragraphs.push(text);
  }
  const plain = paragraphs.join('\n\n');
  need(norm(plain), 'EMPTY_ARTICLE', '请添加正文，不能只有图片。');
  const digest = style.digest || [...plain.replace(/\s+/g, ' ')].slice(0, 100).join('');
  need([...digest].length <= 120, 'LONG_DIGEST', '请将 digest 缩短到 120 字内。');
  const header =
    '<p style="font-size:13px;color:' +
    style.color +
    '">' +
    escape(style.column) +
    ' · ' +
    escape(style.author) +
    '</p>';
  const html = '<section>' + header + serialize(root) + '</section>';
  need(Buffer.byteLength(html) < 1000000, 'LONG_CONTENT', '请缩短正文。');
  const cover = style.cover
    ? await localImage(path.dirname(file), style.cover, true)
    : await artwork(title, style);
  assets.set('cover.png', cover);
  assets.set('article.html', Buffer.from(html));
  assets.set('article.txt', Buffer.from(plain));
  const preview =
    '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'\">" +
    '<title>' +
    escape(title) +
    '</title><body style="background:#f4f5f6;font-family:sans-serif;margin:0;color:#202c36">' +
    '<main style="max-width:660px;margin:auto;padding:24px;background:white">' +
    '<small>本地预览 · ' +
    escape(profile.key) +
    ' / ' +
    escape(profile.platform) +
    '</small>' +
    '<h1 style="font-size:25px">' +
    escape(title) +
    '</h1><img alt="封面预览" style="width:100%" src="cover.png">' +
    '<p style="color:#596775">' +
    escape(digest) +
    '</p><hr>' +
    html +
    '</main></body></html>';
  assets.set('preview.html', Buffer.from(preview));
  const { author, column, tone, theme, color, positioning, audience } = style;
  return {
    assets,
    article: {
      title,
      candidates,
      topic,
      titleMode: mode,
      author,
      column,
      tone,
      theme,
      color,
      positioning,
      audience,
      brief: positioning + ' · 面向' + audience + ' · ' + column,
      digest,
      images,
      cover: style.cover ? 'local' : 'generated',
    },
  };
}
