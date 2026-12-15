import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMetrics, record, importHistory, recommend } from '../lib/studio/learning.mjs';
import { readJSON } from '../lib/studio/store.mjs';

const read = (file) => readJSON(new URL('../examples/' + file, import.meta.url));
const samples = read('history.json');
const [p, lab] = read('profiles.json').accounts;
const [s] = samples;
const o = { ...s, confirmMatch: true, detail: true };
const job = { ...s, id: 'test', articleId: 'article' };
const blank = () => ({ observations: [], jobs: [] });
const code = (code) => ({ code });
const stats = (kind, date) =>
  ({
    read: {
      list: [
        { ref_date: date, msgid: s.msgid, detail: { read_user: 0 } },
        { ref_date: s.published, msgid: s.msgid, detail: { read_user: 300 } },
        { ref_date: date, msgid: '20000_2', detail: { read_user: 200 } },
        { ref_date: date, detail: { read_user: 400 } },
      ],
    },
    share: { list: [] },
    totaldetail: {
      list: [
        {
          ref_date: date,
          msgid: s.msgid,
          detail_list: [
            { stat_date: s.published, like_user: 25 },
            { stat_date: s.date, like_user: 1, comment_count: 0 },
          ],
        },
      ],
    },
  })[kind];

test('metrics are exact per message and date, with distinct zero, null, detail date and totals', async () => {
  const calls = [];
  const row = await fetchMetrics(
    {
      stats: (k, d) => {
        calls.push([k, d]);
        return stats(k, d);
      },
    },
    job,
    o,
  );
  assert.equal(row.readUsers, 0);
  assert.equal(row.shareUsers, null);
  assert.equal(row.detail.likeUsers, 1);
  assert.equal(row.detail.comments, 0);
  assert.deepEqual(calls, [
    ['read', s.date],
    ['share', s.date],
    ['totaldetail', s.published],
  ]);
});

test('wrong date/ID, ambiguous, title drift and invalid dates do not become observations', async () => {
  await assert.rejects(fetchMetrics({ stats }, job, { ...o, msgid: '30000_1' }), code('NO_EXACT_METRIC'));
  await assert.rejects(fetchMetrics({ stats }, job, { ...o, msgid: 'article' }), code('CONFIRM_MSGID'));
  await assert.rejects(fetchMetrics({ stats }, job, { ...o, date: '2026-02-30' }), code('INVALID_DATE'));
  await assert.rejects(
    fetchMetrics({ stats }, job, { ...o, published: '2026-08-01' }),
    code('INVALID_WINDOW'),
  );
  const row = stats('read', s.date).list[0];
  await assert.rejects(
    fetchMetrics({ stats: () => ({ list: [row, row] }) }, job, o),
    code('AMBIGUOUS_METRIC'),
  );
  await assert.rejects(
    fetchMetrics({ stats: () => ({ list: [{ ...row, title: 'wrong' }] }) }, job, o),
    code('METRIC_TITLE_MISMATCH'),
  );
  await assert.rejects(fetchMetrics({ stats: () => ({}) }, job, o), code('METRICS_SCHEMA'));
});
test('observations are versioned; day, source, account and article ID do not silently merge', async () => {
  const data = blank();
  const row = await fetchMetrics({ stats }, job, o);
  assert.equal(record(data, row).status, 'RECORDED');
  assert.equal(record(data, row).status, 'UNCHANGED');
  assert.equal(record(data, { ...row, shareUsers: 1 }).entry.revision, 2);
  assert.throws(() => record(data, { ...row, msgid: '22222_1' }), code('MSGID_CONFLICT'));
  assert.throws(() => record(data, { ...row, run: 'other' }), code('METRIC_BINDING_CONFLICT'));
  assert.equal(data.observations.length, 2);
  assert.equal(data.observations[0].shareUsers, null);
});

test('rankings use both signals, cite counterexamples, separate sources, change with new evidence', () => {
  const data = blank();
  assert.equal(importHistory(data, p, samples).RECORDED, 4);
  assert.equal(importHistory(data, p, samples).UNCHANGED, 4);
  const opts = { source: 'import' };
  const first = recommend(data, p, opts);
  assert.equal(first.ideas[0].column, '阳台实验');
  assert.ok(first.ideas[0].meanReads < first.ideas[1].meanReads);
  assert.equal(first.ideas[0].sampleIds.length, 2);
  assert.equal(first.ideas[0].counterexample.id, samples[1].msgid);
  assert.equal(first.ideas[0].confidence, 'low');
  assert.equal(recommend(data, p).samples, 0);
  assert.equal(recommend(data, lab, opts).samples, 0);
  assert.equal(recommend(data, p, { ...opts, offset: '0' }).samples, 0);
  assert.equal(recommend(data, p, { ...opts, from: samples[2].published }).status, 'INSUFFICIENT_DATA');
  assert.equal(importHistory(data, p, [{ ...samples[3], shareUsers: 100 }]).REVISED, 1);
  assert.equal(recommend(data, p, opts).ideas[0].column, '工具箱');
  assert.equal(recommend(data, p, opts).samples, 4);
  assert.deepEqual(data.jobs, []);
});
test('import validates profile, rejects unknown fields; incomplete and delayed rows are excluded', () => {
  const data = blank();
  for (const item of [
    { ...s, account: 'lab' },
    { ...s, platform: 'sohu' },
    { ...s, foo: 1 },
    { ...s, readUsers: -1 },
  ]) {
    assert.throws(() => importHistory(data, p, [item]), code('INVALID_IMPORT'));
  }
  importHistory(data, p, [...samples.slice(0, 2), { ...samples[2], shareUsers: null }]);
  assert.equal(recommend(data, p, { source: 'import' }).samples, 2);
  for (const row of samples) record(data, { ...row, source: 'api', delayed: row === s });
  assert.equal(recommend(data, p).samples, 3);
});
