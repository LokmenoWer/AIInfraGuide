import { setTimeout as delay } from 'node:timers/promises';
import { api, commentBody, findComment, list, marker } from './previews.mjs';

function upsert(number, body, create = true) {
  const endpoint = `issues/${number}/comments`;
  const previous = findComment(list(`${endpoint}?per_page=100`));
  if (previous && previous.body !== body) {
    api(`issues/comments/${previous.id}`, '-X', 'PATCH', '-f', `body=${body}`);
  } else if (!previous && create) {
    api(endpoint, '-X', 'POST', '-f', `body=${body}`);
  }
}

// Pages may briefly serve the previous deployment from its CDN.
async function waitForCommit(url, sha) {
  for (let i = 0; i < 12; i++) {
    const response = await fetch(`${url}preview-commit.txt?v=${sha}`, {
      signal: AbortSignal.timeout(8000), redirect: 'error',
    }).catch(() => null);
    if (response?.ok && (await response.text()).trim() === sha) return;
    await delay(5000);
  }
  throw new Error(`Preview not live at ${url} for ${sha}`);
}

for (const { number, sha, version, expires, pages } of JSON.parse(process.env.PREVIEWS)) {
  const url = `${process.env.SITE_URL.replace(/\/$/, '')}/pr/${number}/${version}/`;
  if (version) await waitForCommit(url, sha);
  const pr = api(`pulls/${number}`);
  if (pr.state !== 'open' || pr.head.sha !== sha) continue;
  if (version) upsert(number, commentBody(url, sha, pages, expires));
  else upsert(number, `${marker}\n旧版预览已下线。推送新提交或重新运行预览工作流可生成新链接。`, false);
}

const closed = Number(process.env.CLOSED_PR);
if (closed && api(`pulls/${closed}`).state === 'closed') {
  upsert(closed, `${marker}\n此 PR 已关闭，预览已下线。`, false);
}
