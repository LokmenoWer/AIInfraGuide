import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL;
  const rules = process.env.PREVIEW_PR
    ? `Disallow: ${base}/`
    : `Allow: /\nDisallow: ${base}/pr/\nSitemap: ${site?.origin}${base}/sitemap-index.xml`;
  return new Response(`User-agent: *\n${rules}\n`);
};
