import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { api, changedPages, list, matchesHead, previewVersion } from './previews.mjs';

// Each Pages deployment replaces the entire site. Reassemble from current open PRs,
// keeping their search indexes separate from main's already-built Pagefind index.
const previews = [];
let nextExpiry = Infinity;
for (const pr of list('pulls?state=open&base=main&per_page=100')) {
  const { number, head, base } = pr;
  if (head.repo?.id !== base.repo.id) continue;
  const name = `preview-${number}-${head.sha}`;
  const { artifacts } = api(`actions/artifacts?name=${name}&per_page=100`);
  const artifact = artifacts.filter(item => matchesHead(item, pr)).sort((a, b) => b.id - a.id)[0];
  const run = artifact && api(`actions/runs/${artifact.workflow_run.id}`);
  if (run?.event !== 'pull_request' || run.path !== '.github/workflows/preview.yml' ||
      run.conclusion !== 'success') {
    previews.push({ number, sha: head.sha });
    continue;
  }
  const root = `dist/pr/${number}`;
  console.log(`PR #${number}: ${head.sha} (run ${run.id})`);
  execFileSync('gh', ['run', 'download', String(run.id), '--repo', process.env.GITHUB_REPOSITORY,
    '--name', name, '--dir', root]);
  const version = previewVersion(root, head.sha);
  const dir = `${root}/${version}`;
  if (!existsSync(`${dir}/index.html`)) throw new Error(`Missing preview homepage for #${number}`);

  const index = `${dir}/preview-pages.jsonl`;
  const entries = readFileSync(index, 'utf8').trim().split('\n').map(JSON.parse);
  unlinkSync(index);
  const files = list(`pulls/${number}/files?per_page=100`);
  const pages = changedPages(files, entries, path => existsSync(`${dir}${path}index.html`));
  writeFileSync(`${dir}/preview-commit.txt`, head.sha);
  const expires = Math.floor(Date.parse(artifact.expires_at) / 1000);
  nextExpiry = Math.min(nextExpiry, expires);
  previews.push({ number, sha: head.sha, version, expires, pages });
}

if (Number.isFinite(nextExpiry)) writeFileSync('dist/pr/next-expiry.txt', String(nextExpiry));
appendFileSync(process.env.GITHUB_OUTPUT, `previews=${JSON.stringify(previews)}\n`);
