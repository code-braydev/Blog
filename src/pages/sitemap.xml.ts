import type { APIRoute } from "astro";
import { listPosts } from "../lib/posts";

export const GET: APIRoute = ({ site }) => {

  const baseUrl = site!.toString();

  const posts = listPosts();
  const latest = posts.map((p) => p.updatedAt || p.publishedAt).sort().pop() ?? new Date().toISOString().split("T")[0];

  const urls = [
    {
      loc: baseUrl,
      lastmod: latest,
      priority: "1.0",
      changefreq: "weekly",
    },
    {
      loc: `${baseUrl}sobre-mi`,
      lastmod: latest,
      priority: "0.6",
      changefreq: "monthly",
    },
    // Solo las etiquetas indexables (2 artículos o más), igual que en tag/[tag].astro
    ...[...new Set(posts.flatMap((p) => p.tags))]
      .filter((tag) => posts.filter((p) => p.tags.includes(tag)).length >= 2)
      .map((tag) => ({
        loc: `${baseUrl}articulos/tag/${encodeURIComponent(tag)}`,
        lastmod: latest,
        priority: "0.5",
        changefreq: "weekly",
      })),
    ...posts.map((post) => ({
      loc: `${baseUrl}articulos/${post.slug}`,
      lastmod: post.updatedAt || post.publishedAt || new Date().toISOString().split("T")[0],
      priority: "0.8",
      changefreq: "monthly",
    })),
  ];

  const entries = urls
    .map(
      (url) => `  <url>
    <loc>${url.loc}</loc>
    <lastmod>${url.lastmod}</lastmod>
    <changefreq>${url.changefreq}</changefreq>
    <priority>${url.priority}</priority>
  </url>`,
    )
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
