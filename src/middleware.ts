import { appendFileSync } from 'node:fs';
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async ({ props, url }, next) => {
  const response = await next();
  if (!import.meta.env.PROD || !response.headers.get('content-type')?.includes('text/html')) {
    return response;
  }

  const base = import.meta.env.BASE_URL;
  // Astro already knows the final slug, including custom slugs and Chinese filenames.
  // Keep this build-time index out of the published site.
  if (process.env.PREVIEW_PR && props.filePath) {
    const entry = { source: props.filePath, path: url.pathname.slice(base.length), title: props.data.title };
    appendFileSync('dist/preview-pages.jsonl', JSON.stringify(entry) + '\n');
  }

  // Older Markdown articles contain both root-relative images and absolute links to upstream.
  const html = (await response.text()).replace(
    /\b(href|src)=(["'])(?:https:\/\/caomaolufei\.github\.io)?\/AIInfraGuide\/(?!pr\/\d+\/)/g,
    `$1=$2${base}/`,
  );
  return new Response(html, response);
});
