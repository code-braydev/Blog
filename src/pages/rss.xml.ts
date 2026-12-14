import type { APIRoute } from "astro";
import { build } from "@braydev/venus-rss";
import { listPosts } from "../lib/posts";
import { AUTHOR, SITE_NAME } from "../lib/site";

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).toString();

  const feed = build({
    title: SITE_NAME,
    link: url("/"),
    description: `${SITE_NAME}: el blog de programación de ${AUTHOR.alias} (${AUTHOR.name}).`,
    language: "es-co",
    feedLinks: { rss: url("/rss.xml") },
  }).addItems(
    listPosts().map((post) => ({
      title: post.title,
      link: url(`/articulos/${post.slug}`),
      description: post.description,
      pubDate: post.publishedAt,
      categories: post.tags,
    })),
  );

  return new Response(feed.toRss(), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
};
