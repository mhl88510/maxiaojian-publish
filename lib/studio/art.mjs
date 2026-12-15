import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { need, read, StudioError } from './store.mjs';

export const escape = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const width = (s) => Array.from(s).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.58 : 1), 0);
const text = (x, y, size, color, s, bold = false) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" font-size="' +
  size +
  '" font-weight="' +
  (bold ? 700 : 400) +
  '" fill="' +
  color +
  '">' +
  escape(s) +
  '</text>';

// Use a small closed SVG vocabulary, not user-provided SVG or remote images.
export async function artwork(label, profile, card = false) {
  const { color, column, author } = profile;
  const size = width(label) > 40 ? 38 : width(label) > 26 ? 48 : 58;
  const lines = [''];
  const pieces = label.split(/(?<=[：｜，。！？])/u);
  const split =
    pieces.length === 2 &&
    width(label) * size > 905 &&
    pieces.every((p) => width(p) * size <= 905 && width(p) > 4);
  if (split) lines.splice(0, 1, ...pieces);
  for (const c of split ? '' : label) {
    if (width(lines.at(-1) + c) * size > 905) lines.push('');
    lines[lines.length - 1] += c;
  }
  need(lines.length <= 3, 'CARD_TOO_LONG', '缩短标题或 card 图注（建议不超过 60 字）。');
  const bg = card ? '#f4f4ed' : color;
  const ink = card ? '#152e32' : '#ffffff';
  const heading = card ? 'FIELD NOTE' : column;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="510" font-family="sans-serif">' +
    '<rect width="1200" height="510" fill="' +
    bg +
    '"/>' +
    '<circle cx="1160" cy="135" r="212" fill="none" stroke="' +
    ink +
    '" stroke-width="42" opacity=".10"/>' +
    '<circle cx="1070" cy="285" r="110" fill="none" stroke="' +
    ink +
    '" stroke-width="2" opacity=".42"/>' +
    '<rect x="74" y="61" width="42" height="8" fill="' +
    (card ? color : '#f3c378') +
    '"/>' +
    text(138, 74, 26, ink, Array.from(heading).slice(0, 34).join('')) +
    lines
      .map((line, i) => text(74, 275 + (i - (lines.length - 1) / 2) * (size + 19), size, ink, line, true))
      .join('') +
    '<path d="M74 396H1126" stroke="' +
    ink +
    '" opacity=".5"/>' +
    text(74, 452, 25, ink, author) +
    text(980, 452, 21, ink, card ? 'NOTES' : 'EDITION') +
    '</svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function localImage(root, name, cover = false) {
  const base = fs.realpathSync(root);
  need(
    typeof name === 'string' && !/^(?:[a-z]+:|[/\\])|[?#\0]/i.test(name) && /\.(?:png|jpe?g)$/i.test(name),
    'LOCAL_IMAGE_ONLY',
    '请使用稿件目录内的 JPG、PNG 相对路径。',
  );
  let file;
  try {
    file = fs.realpathSync(path.resolve(base, name));
  } catch {
    throw new StudioError('IMAGE_MISSING', '检查图片相对路径和大小写。');
  }
  const rel = path.relative(base, file);
  need(
    !path.isAbsolute(rel) && !rel.startsWith('..') && fs.statSync(file).size <= 10485760,
    'INVALID_IMAGE_PATH_OR_SIZE',
    '图片不能越出稿件目录或超过 10 MiB。',
  );
  const bytes = read(file);
  need(
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
      (bytes.length >= 2 && bytes.readUInt16BE(0) === 0xffd8),
    'INVALID_IMAGE',
    '需要真实 PNG/JPEG 文件。',
  );
  try {
    const image = sharp(bytes, { limitInputPixels: 40000000 }).rotate();
    if (cover) return await image.resize(1200, 510, { fit: 'cover' }).png().toBuffer();
    return await image
      .resize({ width: 1600, withoutEnlargement: true })
      .flatten({ background: 'white' })
      .jpeg({ quality: 86 })
      .toBuffer();
  } catch {
    throw new StudioError('INVALID_IMAGE', '图片无法解码或超出 4000 万像素。');
  }
}
