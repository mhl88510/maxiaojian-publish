import path from 'node:path';
import { init, profiles, account, ledger, readJSON, transaction, need, StudioError } from './store.mjs';
import { importHistory, recommend } from './learning.mjs';
import { credentials } from './wechat.mjs';
import { summary, workflow } from './workflow.mjs';

const specs = {
  init: '',
  demo: '',
  doctor: '',
  build: 'account file',
  history: 'account',
  draft: 'account id execute confirm-rights',
  'delete-draft': 'account id media-id execute confirm-delete',
  publish: 'account id execute confirm-rights',
  status: 'account id live media-id publish-id',
  inventory: 'account date live',
  metrics: 'account id live published date msgid confirm-match detail',
  import: 'account file',
  recommend: 'account source offset from to',
};
const switches = new Set(['execute', 'live', 'confirm-rights', 'confirm-delete', 'confirm-match', 'detail']);
export const help = [
  'maxiaojian-publish studio <命令> [--dir <目录>]',
  '默认 .publish；demo 默认 .publish-demo。init/demo 只接受新目录。',
  '本地：init / demo / doctor / build / history / import / recommend。',
  'draft、publish 分开执行，需 --execute --confirm-rights。delete-draft 需原草稿 ID 和 --execute --confirm-delete。',
  '缺 --execute 时仅演练。远端查询显式加 --live。',
  'build 默认读工作目录内 article.md；--file 相对命令所在目录。',
  ...Object.entries(specs).map(
    ([cmd, args]) =>
      '  ' +
      cmd.padEnd(13) +
      args
        .split(' ')
        .filter(Boolean)
        .map((a) => {
          const value = '--' + a + (switches.has(a) ? '' : ' <值>');
          const optional =
            (switches.has(a) && a !== 'confirm-match') ||
            (a === 'file' && cmd === 'build') ||
            (cmd === 'status' && ['media-id', 'publish-id'].includes(a)) ||
            ['source', 'offset', 'from', 'to'].includes(a);
          return optional ? '[' + value + ']' : value;
        })
        .join(' '),
  ),
  'status 的 --media-id / --publish-id 仅限未知请求对账，正常回读不填。',
  'recommend 默认 --source api --offset 1；--from 和 --to 为可选发表日范围。详见 docs/STUDIO.md。',
].join('\n');

function options(cmd, args) {
  need(Object.hasOwn(specs, cmd), 'INVALID_COMMAND', '查看 studio --help。');
  const allowed = new Set(['dir', ...specs[cmd].split(' ').filter(Boolean)]);
  const result = {};
  for (let i = 0; i < args.length; i++) {
    const flag = args[i],
      name = flag.slice(2);
    need(
      flag.startsWith('--') && allowed.delete(name),
      'INVALID_OPTION',
      '选项重复或不支持；查看 studio --help。',
    );
    const key = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    result[key] = switches.has(name) ? true : args[++i];
    need(
      result[key] && (result[key] === true || !result[key].startsWith('--')),
      'MISSING_VALUE',
      '请检查参数：' + flag,
    );
  }
  return result;
}

async function run(cmd, args) {
  const o = options(cmd, args);
  const dir = path.resolve(o.dir || (cmd === 'demo' ? '.publish-demo' : '.publish'));
  if (cmd === 'init') return init(dir);
  if (cmd === 'demo') return (await import('./demo.mjs')).demo(dir);
  if (cmd === 'doctor') {
    const data = ledger(dir);
    const pins = new Set();
    const rows = profiles(dir).map((p) => {
      let state = 'NATIVE_SETUP_REQUIRED';
      if (p.platform === 'wechat_official') {
        try {
          const { pin } = credentials(p);
          state =
            pins.has(pin) || data.bindings.some((b) => (b.key === p.key) !== (b.pin === pin))
              ? 'ACCOUNT_CHANGED'
              : 'LOCAL_FORMAT_OK';
          pins.add(pin);
        } catch {
          state = 'MISSING_OR_INVALID';
        }
      }
      return { key: p.key, platform: p.platform, state, envPrefix: p.envPrefix };
    });
    const sharp = (await import('sharp')).default;
    return {
      dir,
      mode: data.mode,
      network: false,
      sharp: sharp.versions.sharp,
      profiles: rows,
      hint: '只检本地格式，不证明账号身份、白名单、权限或中文字体。',
    };
  }
  const profile = account(dir, o.account);
  if (cmd === 'build')
    return (await import('./build.mjs')).build(
      dir,
      profile,
      path.resolve(o.file || path.join(dir, 'article.md')),
    );
  if (cmd === 'history') {
    const data = ledger(dir);
    const mine = (x) => x.account === profile.key && x.platform === profile.platform;
    return {
      mode: data.mode,
      jobs: data.jobs.filter(mine).map(summary),
      observations: data.observations.filter(mine),
    };
  }
  if (cmd === 'import') {
    need(o.file, 'FILE_REQUIRED', '请传 --file 指向历史数据 JSON。');
    return transaction(dir, (data) => importHistory(data, profile, readJSON(o.file)));
  }
  if (cmd === 'recommend') return recommend(ledger(dir), profile, o);
  return workflow(dir, profile, cmd, o);
}

export async function studio(args) {
  if (!args.length || ['--help', '-h', 'help'].includes(args[0])) return console.log(help);
  try {
    const value = await run(args[0], args.slice(1));
    const ok = !['ORIGINALITY_FAILED', 'FAILED', 'REVIEW_FAILED', 'DELETED', 'BANNED'].includes(
      value.status,
    );
    console.log(JSON.stringify({ ok, ...value }, null, 2));
    if (!ok) process.exitCode = 2;
  } catch (error) {
    const result =
      error instanceof StudioError
        ? { code: error.code, hint: error.hint }
        : error.code === 'ERR_MODULE_NOT_FOUND' || /sharp.*module|load the "sharp"/i.test(error.message)
          ? {
              code: 'MISSING_DEPENDENCY',
              hint: '请在目标系统运行 npm ci --include=optional --ignore-scripts，勿跨系统复制 node_modules。',
            }
          : {
              code: 'LOCAL_ERROR',
              hint: '请检查目录权限、依赖和账本（studio doctor）。操作中断先查 history，不要重投。',
            };
    console.error(JSON.stringify({ ok: false, ...result }));
    process.exitCode = 2;
  }
}
