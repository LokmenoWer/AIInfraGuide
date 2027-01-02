import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { api, changedPages, list, matchesHead } from './previews.mjs';

// Each Pages deployment replaces the entire site. Reassemble from current open PRs,
// keeping their search indexes separate from main's already-built Pagefind index.
const previews = [];
for (const pr of list('pulls?state=open&base=main&per_page=100')) {
  const { number, head, base } = pr;
  if (head.repo?.id !== base.repo.id) continue;
  const name = `preview-${number}`;
  const { artifacts } = api(`actions/artifacts?name=${name}&per_page=100`);
  const artifact = artifacts.find(item => matchesHead(item, pr));
  if (!artifact) continue;

  const run = api(`actions/runs/${artifact.workflow_run.id}`);
  if (run.event !== 'pull_request' || run.path !== '.github/workflows/preview.yml' ||
      run.conclusion !== 'success') continue;

  const dir = `dist/pr/${number}`;
  console.log(`PR #${number}: ${head.sha} (run ${run.id})`);
  execFileSync('gh', ['run', 'download', String(run.id), '--repo', process.env.GITHUB_REPOSITORY,
    '--name', name, '--dir', dir]);
  if (!existsSync(`${dir}/index.html`)) throw new Error(`Missing preview homepage for #${number}`);

  const index = `${dir}/preview-pages.jsonl`;
  const entries = readFileSync(index, 'utf8').trim().split('\n').map(JSON.parse);
  unlinkSync(index);
  const files = list(`pulls/${number}/files?per_page=100`);
  const pages = changedPages(files, entries, path => existsSync(`${dir}${path}index.html`));
  writeFileSync(`${dir}/preview-commit.txt`, head.sha);
  previews.push({ number, sha: head.sha, pages });
}

appendFileSync(process.env.GITHUB_OUTPUT, `previews=${JSON.stringify(previews)}\n`);
