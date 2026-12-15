import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { validateDocument } from '../schemas.mjs';

export class StudioError extends Error {
  constructor(code, hint) {
    super(code);
    this.code = code;
    this.hint = hint;
  }
}
export function need(ok, code, hint) {
  if (!ok) throw new StudioError(code, hint);
}
export const sha = (value) => createHash('sha256').update(value).digest('hex');
export const json = (value) => JSON.stringify(value, null, 2) + '\n';
export const fingerprint = (value) => sha(json(value)).slice(0, 24);
export const norm = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{Z}\p{C}]/gu, '');
export const when = () => new Date().toISOString();

export function read(file) {
  need(
    fs.lstatSync(file, { throwIfNoEntry: false })?.isFile(),
    'FILE_REQUIRED',
    '检查普通文件：' + path.basename(String(file)),
  );
  return fs.readFileSync(file);
}
export function readJSON(file) {
  const bytes = read(file);
  try {
    return JSON.parse(bytes);
  } catch {
    throw new StudioError('INVALID_JSON', '检查 JSON 语法：' + path.basename(String(file)));
  }
}
export function folder(dir) {
  need(
    fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory(),
    'DIRECTORY_REQUIRED',
    '先运行 studio init；目录不可为符号链接。',
  );
  return dir;
}
export function create(file, data) {
  fs.writeFileSync(file, data, { mode: 0o600, flag: 'wx', flush: true });
}
export function init(dir, demo = false) {
  need(
    !fs.lstatSync(dir, { throwIfNoEntry: false }),
    'DIRECTORY_EXISTS',
    '不会覆盖。请指定一个尚不存在的 --dir。',
  );
  fs.mkdirSync(dir, { mode: 0o700 });
  create(path.join(dir, '.gitignore'), '*\n');
  for (const name of ['profiles.json', 'article.md', 'native.md']) {
    create(path.join(dir, name), fs.readFileSync(new URL('../../examples/' + name, import.meta.url)));
  }
  fs.mkdirSync(path.join(dir, 'runs'), { mode: 0o700 });
  create(
    path.join(dir, 'ledger.json'),
    json({ version: 1, mode: demo ? 'demo' : 'live', bindings: [], jobs: [], observations: [] }),
  );
  return {
    dir,
    next: '编辑 profiles.json 和 article.md，运行 studio build --account notes（自选目录时继续传 --dir）。',
  };
}

export function profiles(dir) {
  const config = readJSON(path.join(folder(dir), 'profiles.json'));
  const check = validateDocument('profiles', config);
  need(
    check.ok,
    'INVALID_PROFILES',
    '请对照 examples/profiles.json：' +
      check.issues
        ?.slice(0, 3)
        .map((x) => x.path + ' ' + x.keyword)
        .join(', '),
  );
  const list = config.accounts;
  for (const field of ['key', 'envPrefix']) {
    const values = list.map((x) => x[field]).filter(Boolean);
    need(values.length === new Set(values).size, 'DUPLICATE_PROFILE', field + ' 不能重复。');
  }
  return list;
}
export function account(dir, key) {
  const profile = profiles(dir).find((x) => x.key === key);
  need(profile, 'ACCOUNT_REQUIRED', '请用 --account 指定 profiles.json 里的唯一 key。');
  return profile;
}
export function ledger(dir) {
  const data = readJSON(path.join(folder(dir), 'ledger.json'));
  need(
    data?.version === 1 &&
      ['live', 'demo'].includes(data.mode) &&
      ['jobs', 'observations', 'bindings'].every((k) => Array.isArray(data[k])),
    'INVALID_LEDGER',
    '停止写入，核对账本版本与备份。',
  );
  return data;
}

// A held lock means a live process OR interrupted work. Never steal by age.
export async function transaction(dir, fn) {
  const lock = path.join(folder(dir), 'writer.lock');
  try {
    create(lock, json({ pid: process.pid, at: when() }));
  } catch {
    throw new StudioError('BUSY', '检查 writer.lock 的进程与 ledger.json；勿并发或清空账本。');
  }
  try {
    const data = ledger(dir);
    const save = () => {
      const tmp = path.join(dir, randomUUID() + '.tmp');
      create(tmp, json(data));
      fs.renameSync(tmp, path.join(dir, 'ledger.json'));
    };
    const result = await fn(data, save);
    save();
    return result;
  } finally {
    fs.unlinkSync(lock);
  }
}
