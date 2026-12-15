import { loadRun } from './build.mjs';
import { credentials, connect, matchArticle, payload, remoteId } from './wechat.mjs';
import { metricOptions, dateOf, fetchMetrics, record, inventory } from './learning.mjs';
import { transaction, ledger, need, json, norm, sha, when } from './store.mjs';

function checkBinding(data, profile, pin) {
  const binding = data.bindings.find((b) => b.key === profile.key || b.pin === pin);
  need(
    !binding || (binding.key === profile.key && binding.pin === pin),
    'ACCOUNT_CHANGED',
    '账号与原 AppID 绑定不一致，检查环境变量；不要换号或覆盖旧账。',
  );
  return binding;
}

// Persist intent BEFORE each effect. Failed readback never invalidates a known ID.
async function effect(job, save, stage, invoke, accept) {
  const event = { at: when(), stage, outcome: 'UNKNOWN' };
  job.events.push(event);
  job.pending = stage;
  save();
  try {
    accept(await invoke());
    event.outcome = 'ACCEPTED';
    job.pending = null;
  } catch (error) {
    if (error.rejected) {
      event.code = error.code;
      event.outcome = 'REJECTED';
      job.pending = null;
    }
    save();
    throw error;
  }
  save();
}

function preflight(op, data, profile, run, o) {
  if (op === 'inventory') {
    dateOf(o.date);
    return;
  }
  const { id, manifest: m } = run;
  const job = data.jobs.find((j) => j.id === id);
  need(
    !job || (job.account === profile.key && job.platform === profile.platform && job.title === m.title),
    'JOB_MISMATCH',
    '请核对账号与快照。',
  );
  if (['draft', 'publish', 'delete-draft'].includes(op)) {
    need(
      m.profileHash === sha(json(profile)),
      'PROFILE_CHANGED',
      '人设已变化，请恢复审核时的配置或核对新快照。',
    );
    need(
      !profile.requireOriginal,
      'ORIGINALITY_UNAVAILABLE',
      '此账号要求平台原创声明，请在原账号人工处理；接口不能验证。',
    );
    need(!job?.pending, 'UNKNOWN_NO_RETRY', '存在结果未知的请求；仅可 status 对账，不能重试。');
  }
  if (op === 'draft') {
    const collision =
      data.jobs.some(
        (j) =>
          j.id !== id &&
          j.account === profile.key &&
          (norm(j.title) === norm(m.title) || j.bodyHash === m.files['article.txt']),
      ) || data.observations.some((x) => x.account === profile.key && norm(x.title) === norm(m.title));
    need(!collision, 'PRIOR_WORK', '本地同号有同标题或相同正文，先核对原任务。');
    need(!job?.mediaId, 'DRAFT_EXISTS', '已有草稿 ID，请使用 status；不要补建。');
  } else {
    need(job, 'JOB_REQUIRED', '先核对 history，尚无该稿的操作记录。');
    if (op === 'delete-draft') {
      need(
        job.status === 'DRAFT_VERIFIED' &&
          !job.publishId &&
          !job.articleId &&
          job.events.some((e) => e.stage === 'draft/add' && e.outcome === 'ACCEPTED'),
        'NOT_READY',
        '只允许删除本账本直接建成、已核对且未提交的草稿。',
      );
      need(
        remoteId(job.mediaId) === o.mediaId,
        'DRAFT_ID_MISMATCH',
        '请逐字核对 history 的草稿 mediaId 与 --media-id。',
      );
    }
    if (op === 'publish') {
      need(
        job.status === 'DRAFT_VERIFIED' && job.mediaId && !job.publishId,
        'NOT_READY',
        '只提交已回读的原草稿一次。请先 status。',
      );
    }
    if (op === 'metrics') {
      need(
        job.status === 'PUBLISHED' && job.articleId,
        'NOT_PUBLISHED',
        '须先 status 核对发表结果与文章。',
      );
      metricOptions(o);
    }
    if (op === 'status') {
      if (o.mediaId)
        need(
          job.pending === 'draft/add' && !job.mediaId && !o.publishId,
          'INVALID_RECOVERY',
          '仅可补核结果未知的 draft/add。',
        );
      if (o.publishId)
        need(
          job.pending === 'freepublish/submit' && !job.publishId && !o.mediaId,
          'INVALID_RECOVERY',
          '仅可补核结果未知的发表请求。',
        );
      need(
        job.mediaId || o.mediaId,
        'NO_REMOTE_ID',
        '没有可读回的草稿 ID；检查 history 和平台素材/草稿，不要重传。',
      );
      need(
        job.pending !== 'freepublish/submit' || o.publishId,
        'UNKNOWN_NO_RETRY',
        '需从原回执取得 --publish-id 后核对。',
      );
    }
  }
  return job;
}

async function verifyDraft(api, job, run, mediaId) {
  const hash = matchArticle(await api.draft(mediaId), payload(run, job.uploaded), { draft: true });
  need(!job.contentHash || hash === job.contentHash, 'DRAFT_CHANGED', '原草稿已改变。');
  job.mediaId = mediaId;
  job.contentHash = hash;
  job.status = 'DRAFT_VERIFIED';
  job.verifiedAt = when();
}

async function verifyDeletion(api, job) {
  try {
    await api.draft(job.mediaId);
  } catch (error) {
    // Only after an acknowledged delete of the previously verified ID.
    if (error.code !== 'WECHAT_40007') throw error;
    job.status = 'DRAFT_DELETED';
    job.deletionCheck = { at: when(), code: error.code };
    return;
  }
  need(false, 'DRAFT_STILL_PRESENT', '删除已受理，但仍能读到草稿。只用 status --live 复查，不要重删。');
}

async function verifyPublication(api, job, run, publishId) {
  const response = await api.status(publishId);
  const code = response.publish_status;
  need(
    response.publish_id === undefined || String(response.publish_id) === String(publishId),
    'PUBLISH_ID_MISMATCH',
    '发表 ID 不一致。',
  );
  need(Number.isInteger(code) && code >= 0 && code <= 6, 'STATUS_UNKNOWN', '无法识别状态，保留提交记录。');
  if (code === 0) {
    const articleId = remoteId(response.article_id);
    need(!job.articleId || job.articleId === articleId, 'ARTICLE_ID_CHANGED', '文章 ID 不一致。');
    const article = await api.article(articleId);
    need(!article.article_id || article.article_id === articleId, 'ARTICLE_ID_CHANGED', '回读 ID 不一致。');
    matchArticle(article, payload(run, job.uploaded));
    job.articleId = articleId;
    job.publishId = publishId;
    job.verifiedAt = when();
    const url = article.news_item[0].url || response.article_detail?.item?.[0]?.article_url;
    if (
      typeof url === 'string' &&
      /^https?:\/\/mp\.weixin\.qq\.com\//.test(url) &&
      !/(?:token|ticket|secret|session|password)=/i.test(url)
    )
      job.url = url;
  } else {
    need(
      job.publishId === publishId,
      'RECOVERY_NOT_VERIFIED',
      '暂不能把此 ID 与稿件对应；须发表成功并回读同稿。',
    );
  }
  job.status = [
    'PUBLISHED',
    'PROCESSING',
    'ORIGINALITY_FAILED',
    'FAILED',
    'REVIEW_FAILED',
    'DELETED',
    'BANNED',
  ][code];
  job.platformStatus = code;
  job.checkedAt = when();
}

export function summary(job) {
  const {
    id,
    account,
    title,
    status,
    mediaId,
    publishId,
    articleId,
    url,
    pending,
    events,
    verifiedAt,
    deletionCheck,
    platformStatus,
  } = job;
  return {
    id,
    account,
    title,
    status,
    mediaId,
    publishId,
    articleId,
    url,
    pending,
    events,
    verifiedAt,
    deletionCheck,
    platformStatus,
    publicPageVerified: false,
    originalDeclarationVerified: false,
  };
}

export async function workflow(dir, profile, op, o, simulation) {
  need(profile.platform === 'wechat_official', 'WECHAT_ONLY', '其他平台请沿 build 的导出路径操作。');
  const deleting = op === 'delete-draft';
  const write = ['draft', 'publish'].includes(op) || deleting;
  const network = write ? o.execute : o.live;
  const run = op === 'inventory' ? null : loadRun(dir, profile, o.id);
  if (!network) {
    preflight(op, ledger(dir), profile, run, o);
    return {
      status: 'DRY_RUN',
      op,
      id: o.id,
      account: profile.key,
      title: run?.manifest.title,
      network: false,
      next: deleting
        ? '确认删除这篇草稿后才可使用 --execute --confirm-delete。'
        : write
          ? '核对账号、预览与权利后才可使用 --execute --confirm-rights。'
          : '需要在线回读时显式传 --live。',
    };
  }
  need(
    !deleting || o.confirmDelete,
    'DELETE_CONFIRMATION_REQUIRED',
    '删除草稿不可撤销，请核对后显式传 --confirm-delete。',
  );
  need(
    !write || deleting || o.confirmRights,
    'RIGHTS_REQUIRED',
    '请先核对版权与授权；--confirm-rights 不会勾选平台原创。',
  );
  return transaction(dir, async (data, save) => {
    need(data.mode === (simulation ? 'demo' : 'live'), 'MODE_MISMATCH', '演示账本不能连接真实平台。');
    let job = preflight(op, data, profile, run, o);
    need(
      !simulation || (simulation.env && typeof simulation.fetch === 'function'),
      'DEMO_INVALID',
      '演示必须使用模拟响应。',
    );
    const cred = credentials(profile, simulation?.env);
    const binding = checkBinding(data, profile, cred.pin);
    need(!deleting || binding, 'ACCOUNT_CHANGED', '缺少原账号绑定，不能删除草稿。');
    const api = await connect(cred, simulation?.fetch);
    if (!binding) {
      data.bindings.push({ key: profile.key, pin: cred.pin });
      save();
    }
    if (op === 'inventory') return { rows: inventory(await api.stats('read', o.date), o.date) };
    if (op === 'draft') {
      await api.checkTitles(run.manifest.title, true);
      if (!job) {
        const { account, platform, title, column, topic, files } = run.manifest;
        job = {
          id: run.id,
          account,
          platform,
          title,
          column,
          topic,
          bodyHash: files['article.txt'],
          status: 'PREPARING',
          uploaded: {},
          events: [],
        };
        data.jobs.push(job);
      }
      for (const name of ['cover.png', ...run.manifest.images.map((i) => i.src)]) {
        if (!job.uploaded[name])
          await effect(
            job,
            save,
            'upload:' + name,
            () => api.upload(name, run.assets.get(name)),
            (value) => {
              job.uploaded[name] = value;
            },
          );
      }
      const article = payload(run, job.uploaded);
      need(Buffer.byteLength(article.content) <= 1000000, 'LONG_CONTENT', '请缩短正文并核对已上传的素材。');
      await effect(
        job,
        save,
        'draft/add',
        () => api.add(article),
        (id) => {
          job.mediaId = id;
          job.status = 'DRAFT_CREATED';
        },
      );
      await verifyDraft(api, job, run, job.mediaId);
    } else if (deleting) {
      await verifyDraft(api, job, run, job.mediaId);
      await effect(
        job,
        save,
        'draft/delete',
        () => api.deleteDraft(job.mediaId),
        () => {
          job.status = 'DRAFT_DELETE_ACCEPTED';
        },
      );
      await verifyDeletion(api, job);
    } else if (op === 'publish') {
      await api.checkTitles(job.title, false);
      await verifyDraft(api, job, run, job.mediaId);
      await effect(
        job,
        save,
        'freepublish/submit',
        () => api.submit(job.mediaId),
        (id) => {
          job.publishId = id;
          job.status = 'SUBMITTED';
        },
      );
    } else if (op === 'status') {
      if (['DRAFT_DELETE_ACCEPTED', 'DRAFT_DELETED'].includes(job.status)) {
        await verifyDeletion(api, job);
        return summary(job);
      }
      if (job.pending === 'draft/delete') {
        await api.draft(job.mediaId);
        need(false, 'UNKNOWN_NO_RETRY', '删除响应未知，草稿仍可读；请人工核对，不要重删。');
      }
      if (job.publishId || o.publishId)
        await verifyPublication(api, job, run, job.publishId || remoteId(o.publishId));
      else await verifyDraft(api, job, run, job.mediaId || remoteId(o.mediaId));
      if (job.pending) {
        job.events.push({ at: when(), stage: job.pending, outcome: 'RECONCILED' });
        job.pending = null;
      }
    } else if (op === 'metrics') {
      return record(data, await fetchMetrics(api, job, o));
    }
    return summary(job);
  });
}
