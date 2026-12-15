import { need, when, norm, json } from './store.mjs';

const day = 86400000;
const validId = (value) => typeof value === 'string' && /^\d{1,20}_[1-9]\d{0,4}$/.test(value);
const validCount = (n) => Number.isSafeInteger(n) && n >= 0;
export function dateOf(value) {
  const time = Date.parse(value);
  need(
    typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(time) &&
      new Date(time).toISOString().slice(0, 10) === value,
    'INVALID_DATE',
    '请用 YYYY-MM-DD 的有效日期。',
  );
  return time;
}
function age(published, date) {
  const days = (dateOf(date) - dateOf(published)) / day;
  need(days >= 0, 'INVALID_WINDOW', '采样日不能早于发表日。');
  return days;
}
export function metricOptions(o) {
  need(
    validId(o.msgid) && o.confirmMatch,
    'CONFIRM_MSGID',
    '请核对单篇统计 msgid（数字_序号）与原作品，传 --confirm-match。',
  );
  age(o.published, o.date);
}
export function inventory(response, date) {
  need(Array.isArray(response.list), 'METRICS_SCHEMA', '统计接口未返回 list，请核对接口权限和数据版本。');
  return response.list
    .filter((x) => x?.ref_date === date && validId(x.msgid))
    .map((x) => ({ msgid: x.msgid, date, title: typeof x.title === 'string' ? x.title : null }));
}
function select(response, o, title) {
  inventory(response, o.date);
  const rows = response.list.filter((r) => r?.ref_date === o.date && r.msgid === o.msgid);
  need(rows.length <= 1, 'AMBIGUOUS_METRIC', '同 ID 同日多行，先核口径，不合计。');
  const row = rows[0];
  need(!row?.title || row.title === title, 'METRIC_TITLE_MISMATCH', '统计行标题与已发表作品不一致。');
  return row;
}
export async function fetchMetrics(api, job, o) {
  metricOptions(o);
  const reads = await api.stats('read', o.date);
  const shares = await api.stats('share', o.date);
  const a = select(reads, o, job.title),
    b = select(shares, o, job.title);
  need(a || b, 'NO_EXACT_METRIC', '无精确单篇数据；核对账号、日期和 msgid，不把账号汇总当单篇。');
  const count = (value) => (validCount(value) ? value : null);
  const row = {
    source: 'api',
    platform: job.platform,
    account: job.account,
    run: job.id,
    articleId: job.articleId,
    title: job.title,
    topic: job.topic,
    column: job.column,
    msgid: o.msgid,
    published: o.published,
    date: o.date,
    readUsers: count(a?.detail?.read_user),
    shareUsers: count(b?.detail?.share_user),
    delayed: [reads, shares].some((x) => [true, 'true', 1, '1'].includes(x.is_delay)),
  };
  if (o.detail) {
    const total = await api.stats('totaldetail', o.published);
    const matched = select(total, { ...o, date: o.published }, job.title);
    const list = matched?.detail_list;
    need(!matched || Array.isArray(list), 'METRICS_SCHEMA', '缺少 detail_list。');
    const exact = (list || []).filter((x) => x?.stat_date === o.date);
    need(exact.length <= 1, 'AMBIGUOUS_METRIC', '同日详情不唯一。');
    const detail = exact[0];
    row.detail = detail
      ? {
          statDate: o.date,
          likeUsers: count(detail.like_user),
          comments: count(detail.comment_count),
          collectionUsers: count(detail.collection_user),
          readUsers: count(detail.read_user),
          shareUsers: count(detail.share_user),
        }
      : null;
    row.detailDelayed = [true, 'true', 1, '1'].includes(total.is_delay);
  }
  need(
    row.readUsers !== null || row.shareUsers !== null,
    'METRICS_SCHEMA',
    '未取得有效人数，检查接口版本。',
  );
  return row;
}

export function record(data, row) {
  const history = data.observations.filter(
    (x) => x.source === row.source && x.account === row.account && x.platform === row.platform,
  );
  for (const x of history) {
    if (row.run && x.run === row.run)
      need(x.msgid === row.msgid, 'MSGID_CONFLICT', '原稿已有不同统计 ID。');
    if (x.msgid !== row.msgid) continue;
    need(
      ['run', 'articleId', 'published', 'title', 'topic', 'column'].every((k) => x[k] === row[k]),
      'METRIC_BINDING_CONFLICT',
      '此单篇统计 ID 已绑定另一稿或发表日。',
    );
  }
  const prior = history.findLast((x) => x.msgid === row.msgid && x.date === row.date);
  if (prior) {
    const { observedAt, revision, ...previous } = prior;
    if (json(previous) === json(row)) return { status: 'UNCHANGED', entry: prior };
  }
  const entry = { ...row, observedAt: when(), revision: (prior?.revision || 0) + 1 };
  data.observations.push(entry);
  return { status: prior ? 'REVISED' : 'RECORDED', entry };
}

export function importHistory(data, profile, rows) {
  const fields = [
    'platform',
    'account',
    'msgid',
    'published',
    'date',
    'title',
    'topic',
    'column',
    'readUsers',
    'shareUsers',
  ];
  need(Array.isArray(rows) && rows.length > 0, 'IMPORT_EMPTY', '需要非空 JSON 数组。');
  const counts = { RECORDED: 0, REVISED: 0, UNCHANGED: 0 };
  for (const [i, r] of rows.entries()) {
    need(
      r &&
        r.platform === profile.platform &&
        r.account === profile.key &&
        Object.keys(r).length === fields.length &&
        fields.every((k) => Object.hasOwn(r, k)) &&
        typeof r.msgid === 'string' &&
        (profile.platform === 'wechat_official' ? validId(r.msgid) : /^[\w-]{1,128}$/.test(r.msgid)) &&
        ['topic', 'title'].every((k) => typeof r[k] === 'string' && norm(r[k]) && r[k].length <= 160) &&
        profile.columns.includes(r.column) &&
        [r.readUsers, r.shareUsers].every((v) => v === null || validCount(v)),
      'INVALID_IMPORT',
      '检查第 ' + (i + 1) + ' 条记录的账号、栏目、ID 和人数，参见 examples/history.json。',
    );
    age(r.published, r.date);
    const row = Object.fromEntries(fields.map((k) => [k, r[k]]));
    counts[record(data, { source: 'import', ...row, delayed: false }).status]++;
  }
  return counts;
}

const round = (n) => Number(n.toFixed(3));
export function recommend(
  data,
  profile,
  { source = 'api', offset = '1', from = '1970-01-01', to = '9999-12-31' } = {},
) {
  need(
    ['api', 'import'].includes(source) && /^\d{1,3}$/.test(offset) && dateOf(from) <= dateOf(to),
    'INVALID_FILTER',
    '检查 --source api|import、--offset 天数和发表日期区间。',
  );
  const history = data.observations.filter(
    (x) => x.account === profile.key && x.platform === profile.platform,
  );
  const latest = new Map();
  for (const row of history) {
    if (
      row.source === source &&
      row.published >= from &&
      row.published <= to &&
      age(row.published, row.date) === Number(offset)
    ) {
      latest.set(row.msgid, row);
    }
  }
  const rows = [...latest.values()].filter(
    (x) =>
      !x.delayed &&
      validCount(x.readUsers) &&
      validCount(x.shareUsers) &&
      profile.columns.includes(x.column),
  );
  const base = {
    source,
    account: profile.key,
    platform: profile.platform,
    window: { from, to, daysAfterPublication: Number(offset) },
    samples: rows.length,
    excluded: latest.size - rows.length,
  };
  if (rows.length < 3 || !rows.some((x) => x.readUsers))
    return {
      ...base,
      status: 'INSUFFICIENT_DATA',
      hint: '同号同来源同观察日需要至少三篇完整样本，并有非零阅读。',
      ideas: [],
    };
  const mean = (items, f) => items.reduce((s, x) => s + f(x), 0) / items.length;
  const max = rows.reduce((n, x) => Math.max(n, x.readUsers), 0);
  const engagement = (x) => Math.min(1, x.shareUsers / (x.readUsers + 20));
  const bestRate = rows.reduce((n, x) => Math.max(n, engagement(x)), 0);
  const score = (x) =>
    (60 * Math.log1p(x.readUsers)) / Math.log1p(max) + 40 * (bestRate ? engagement(x) / bestRate : 0);
  const global = mean(rows, score);
  const ideas = [];
  const known = new Set(
    [...history, ...data.jobs.filter((j) => j.account === profile.key)].map((x) => norm(x.title)),
  );
  for (const column of profile.columns) {
    const group = rows.filter((x) => x.column === column).sort((a, b) => score(b) - score(a));
    if (!group.length) continue;
    const strongest = group[0];
    const next = ['换一个条件，结果还一样吗？', '最容易忽略的例外', '给新手的复查表']
      .map((s) => strongest.topic + '：' + s)
      .find((title) => !known.has(norm(title)));
    if (!next) continue;
    known.add(norm(next));
    const n = group.length;
    const against = group.at(-1);
    ideas.push({
      column,
      next,
      audience: profile.audience,
      score: round((n * mean(group, score) + 2 * global) / (n + 2)),
      confidence: n >= 8 ? 'medium' : 'low',
      sampleIds: group.map((x) => x.msgid),
      meanReads: round(mean(group, (x) => x.readUsers)),
      meanShares: round(mean(group, (x) => x.shareUsers)),
      evidence: {
        id: strongest.msgid,
        title: strongest.title,
        reads: strongest.readUsers,
        shares: strongest.shareUsers,
      },
      counterexample:
        n > 1 && score(against) < score(strongest)
          ? {
              id: against.msgid,
              title: against.title,
              reads: against.readUsers,
              shares: against.shareUsers,
            }
          : null,
      rationale: '同栏阅读与分享综合排序，围绕表现较好的主题补做验证；非因果预测。',
    });
  }
  return {
    ...base,
    status: ideas.length ? 'RANKED' : 'NO_NEW_ANGLE',
    ideas: ideas.sort((a, b) => b.score - a.score),
  };
}
