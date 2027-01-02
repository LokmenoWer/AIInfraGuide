import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExternalLinks from 'rehype-external-links';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeTableWrap from './src/utils/rehype-table-wrap.mjs';
import rehypeReferences from './src/utils/rehype-references.mjs';

const owner = (process.env.GITHUB_REPOSITORY_OWNER || 'caomaolufei').toLowerCase();
const { PREVIEW_PR: preview, PREVIEW_VERSION: version } = process.env;
if (preview && (!/^[1-9]\d*$/.test(preview) || !/^[a-f0-9]{12}-[a-f0-9]{12}-[a-f0-9]{24}$/.test(version))) {
  throw new Error('Invalid preview PR or version');
}
const base = preview ? `/AIInfraGuide/pr/${preview}/${version}` : '/AIInfraGuide';

export default defineConfig({
  site: `https://${owner}.github.io`,
  base,
  redirects: {
    '/inference/模块四-推理优化/第6章-分布式推理/65-多节点部署': `${base}/inference/模块四-推理优化/第6章-分布式推理/66-多节点部署`,
    '/inference/模块四-推理优化/第6章-分布式推理/66-vllm分布式部署实战': `${base}/inference/模块四-推理优化/第6章-分布式推理/67-vllm分布式部署实战`,
  },
  integrations: [tailwind(), !preview && sitemap()],
  experimental: {
    contentLayer: true,
  },
  markdown: {
    shikiConfig: {
      langAlias: { cuda: 'cpp' },
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: 'light',
      wrap: false,
    },
    remarkPlugins: [remarkMath],
    rehypePlugins: [
      rehypeSlug,
      [rehypeAutolinkHeadings, { behavior: 'wrap' }],
      [rehypeExternalLinks, { target: '_blank', rel: ['nofollow', 'noopener'] }],
      rehypeKatex,
      rehypeTableWrap,
      rehypeReferences,
    ],
  },
});
