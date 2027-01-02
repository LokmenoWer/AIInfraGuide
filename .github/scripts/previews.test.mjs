import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changedPages, commentBody, findComment, marker, matchesHead, previewVersion } from './previews.mjs';

const source = 'docs/guides/模块一/3.1 AI Infra.md';
const title = '3.1 AI Infra';
const entries = [
  { source, path: '/prerequisites/%E6%A8%A1%E5%9D%97/31-ai-infra/', title },
  { source, path: '/guides/31-ai-infra/', title },
  { source: 'docs/posts/新.md', path: '/blog/custom/', title: '公告' },
  { source: 'docs/interview/a.md', path: '/interview/a/', title: '面试' },
];

test('uses the emitted module URL and new filename for a rename', () => {
  const files = [{ filename: source, status: 'renamed', previous_filename: 'old.md' }];
  for (const routes of [entries, entries.slice().reverse()]) {
    assert.deepEqual(changedPages(files, routes, () => true),
      [{ path: '/prerequisites/模块/31-ai-infra/', title }]);
  }
});

test('keeps published posts, interviews and static pages, skips missing and deleted routes', () => {
  const files = ['docs/posts/新.md', 'docs/interview/a.md', 'docs/posts/draft.md', 'README.md',
    'src/pages/index.astro', 'src/pages/about/roadmap.astro', 'src/pages/cuda/index.astro',
    'src/pages/blog/[...slug].astro', 'src/pages/missing.astro'].map(filename => ({ filename }));
  files.push({ filename: source, status: 'removed' });
  const pages = changedPages(files, entries, path => path !== '/missing/');
  assert.deepEqual(pages.map(p => p.path), ['/blog/custom/', '/interview/a/', '/', '/about/roadmap/', '/cuda/']);
});

test('only uses local paths and escapes Markdown in the comment', () => {
  const files = [{ filename: source }];
  for (const path of ['//other/', '/%2e%2e/', '/bad%/', 'https://other/', '/%5cother/']) {
    assert.deepEqual(changedPages(files, [{ source, path, title }], () => true), []);
  }
  const url = 'https://example.org/pr/1/123456789abc-aaaaaaaaaaaa-bbbbbbbbbbbbbbbbbbbbbbbb/';
  const body = commentBody(url, '123456789abc',
    [{ title: '[link](url)\n@team', path: '/a b/中文(1)/' }], 1800000000);
  assert.ok(body.includes(url + 'a%20b/%E4%B8%AD%E6%96%87%281%29/'));
  assert.match(body, /2027-01-15 08:00 UTC/);
  assert.ok(!body.includes('@team') && !body.includes('[link]'));
  assert.match(commentBody(url, 'abcd', [], 1800000000), /没有可单独预览/);
});

test('ignores stale commits, forks and expired artifacts', () => {
  const repo = { id: 9 };
  const pr = { base: { repo }, head: { repo, sha: 'abc', ref: 'docs' } };
  const run = { head_repository_id: 9, head_sha: 'abc', head_branch: 'docs' };
  const artifact = { workflow_run: run, expires_at: new Date(2000).toISOString() };
  assert.ok(matchesHead(artifact, pr, 1999));
  assert.ok(!matchesHead(artifact, pr, 2000));
  assert.ok(!matchesHead({ ...artifact, expired: true }, pr, 1999));
  for (const change of [{ head_sha: 'def' }, { head_repository_id: 10 }, { head_branch: 'main' }]) {
    assert.ok(!matchesHead({ ...artifact, workflow_run: { ...run, ...change } }, pr, 1999));
  }
});

test('only accepts one versioned directory matching the PR head', t => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sha = '123456789abc' + '0'.repeat(28);
  const version = '123456789abc-aaaaaaaaaaaa-bbbbbbbbbbbbbbbbbbbbbbbb';
  assert.throws(() => previewVersion(dir, sha));
  mkdirSync(join(dir, version));
  assert.equal(previewVersion(dir, sha), version);
  assert.throws(() => previewVersion(dir, 'f'.repeat(40)));
  mkdirSync(join(dir, 'other'));
  assert.throws(() => previewVersion(dir, sha));
});

test('reuses only the preview comment written by GitHub Actions', () => {
  const bot = { login: 'github-actions[bot]' };
  const comments = [
    { user: { login: 'author' }, body: marker },
    { user: bot, body: 'Other check' },
    { user: bot, body: marker + '\nOld preview' },
  ];
  assert.equal(findComment(comments), comments[2]);
  assert.equal(findComment(comments.slice(0, 2)), undefined);
});
