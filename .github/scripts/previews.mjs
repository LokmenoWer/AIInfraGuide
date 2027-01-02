import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

export function api(path, ...args) {
  const endpoint = `repos/${process.env.GITHUB_REPOSITORY}/${path}`;
  const data = execFileSync('gh', ['api', endpoint, ...args], { encoding: 'utf8', maxBuffer: 32 << 20 });
  return JSON.parse(data);
}

export function list(path) {
  return api(path, '--paginate', '--slurp').flat();
}

// Never publish an artifact from a different repository, branch or revision.
export function matchesHead({ expired, expires_at, workflow_run: run }, { head, base }, now = Date.now()) {
  return !expired && Date.parse(expires_at) > now && head.repo?.id === base.repo.id &&
    run?.head_repository_id === base.repo.id && run.head_branch === head.ref && run.head_sha === head.sha;
}

export function previewVersion(root, sha) {
  const [folder, extra] = readdirSync(root, { withFileTypes: true });
  if (extra || !folder?.isDirectory() || !/^[a-f0-9]{12}-[a-f0-9]{12}-[a-f0-9]{24}$/.test(folder.name) ||
      !folder.name.startsWith(sha.slice(0, 12) + '-')) throw new Error('Unexpected preview directory');
  return folder.name;
}

function localPath(path) {
  try {
    const decoded = decodeURIComponent(path);
    if (!/^\/([^/]+\/)*$/.test(decoded) || /[\\?#\x00-\x1f]/.test(decoded) ||
        decoded.split('/').some(part => part === '..' || part === '.')) return;
    return decoded;
  } catch {
    return;
  }
}

export function changedPages(files, entries, built) {
  const routes = new Map();
  for (const { source, path, title } of entries) {
    const route = localPath(path);
    if (!route || !built(route)) continue;
    // Most guides are also generated under /guides/. Prefer the module with its sidebar.
    if (!routes.has(source) || !route.startsWith('/guides/')) routes.set(source, { path: route, title });
  }

  const pages = new Map();
  for (const { filename, status } of files) {
    if (status === 'removed') continue;
    let entry = routes.get(filename);
    const page = /^src\/pages\/([^\[\]]+)\.astro$/.exec(filename);
    if (page) {
      const route = `/${page[1]}/`.replace(/\/index\/$/, '/');
      const path = localPath(route);
      if (path && built(path)) entry = { path, title: path === '/' ? '首页' : path };
    }
    if (entry) pages.set(entry.path, entry);
  }
  return [...pages.values()];
}

export const marker = '<!-- aiinfraguide-pr-preview -->';

export function commentBody(url, sha, pages, expires) {
  const date = new Date(expires * 1000).toISOString().slice(0, 16).replace('T', ' ');
  const lines = [marker, `🚀 预览部署完成！[打开预览站](${url}) · \`${sha.slice(0, 12)}\``, ''];
  if (!pages.length) {
    lines.push('本次改动没有可单独预览的页面，可从首页检查效果。');
  } else {
    lines.push(`✨ 本 PR 修改了以下 ${pages.length} 个页面`, '');
    for (const { title, path } of pages.slice(0, 25)) {
      const label = String(title || path).slice(0, 160).replace(/\s+/g, ' ')
        .replace(/[\\[\]`*~_<>]/g, '\\$&').replaceAll('@', '&#64;');
      const route = path.slice(1).split('/').map(encodeURIComponent).join('/')
        .replaceAll('(', '%28').replaceAll(')', '%29');
      lines.push(`- [${label}](${url}${route})`);
    }
    if (pages.length > 25) lines.push('', '仅列出前 25 个页面。');
  }
  lines.push('', `预览将在 ${date} UTC 后自动清理。更新版本或关闭 PR 时，旧链接会提前失效。`);
  return lines.join('\n');
}

export function findComment(comments) {
  return comments.find(c => c.user.login === 'github-actions[bot]' && c.body?.startsWith(marker));
}
