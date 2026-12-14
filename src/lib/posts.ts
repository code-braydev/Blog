import fs from 'node:fs';
import path from 'node:path';

export interface PostMeta {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
  tags: string[];
  readingTime: string;
  cover?: string;
  /** <title> para Google (50-60 caracteres). Si falta, se usa el título. */
  seoTitle?: string;
  keywords?: string[];
  coverAlt?: string;
  faq?: { q: string; a: string }[];
}

export interface Post extends PostMeta {
  bodyHtml: string;
}

export type PostStatus = 'borrador' | 'publicado';

const POSTS_DIR = path.join(process.cwd(), 'src', 'content', 'posts');
// Estas dos carpetas están en .gitignore: nunca se suben.
const DRAFTS_DIR = path.join(process.cwd(), 'src', 'content', 'drafts');
const DRAFT_IMAGES_DIR = path.join(process.cwd(), 'public', 'borradores');
const DRAFT_IMAGE_URL = /\/borradores\/([a-zA-Z0-9._-]+)/g;

export function slugify(input: string): string {
  const clean = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .trim();
  return clean || 'articulo';
}

export function readingTime(bodyHtml: string): string {
  const text = bodyHtml
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = text ? text.split(' ').length : 0;
  const minutes = Math.max(1, Math.round(words / 200));
  return `${minutes} min`;
}

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readDir(dir: string): Post[] {
  if (!fs.existsSync(dir)) return [];
  const posts: Post[] = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    try {
      posts.push(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')) as Post);
    } catch (e) {
      console.warn(`[posts] No se pudo leer ${file}:`, e);
    }
  }
  return posts;
}

const fileFor = (dir: string, slug: string) => path.join(dir, `${slugify(slug)}.json`);

function write(dir: string, post: Post): Post {
  ensureDir(dir);
  const final: Post = {
    ...post,
    slug: slugify(post.slug || post.title),
    readingTime: readingTime(post.bodyHtml),
  };
  fs.writeFileSync(fileFor(dir, final.slug), JSON.stringify(final, null, 2) + '\n', 'utf-8');
  return final;
}

/** Solo los publicados: es lo que se ve en el sitio. */
export function listPosts(): Post[] {
  return readDir(POSTS_DIR).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/** Solo los borradores (los más recientes primero). */
export function listDrafts(): Post[] {
  return readDir(DRAFTS_DIR).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

export function postExists(slug: string): boolean {
  return fs.existsSync(fileFor(POSTS_DIR, slug)) || fs.existsSync(fileFor(DRAFTS_DIR, slug));
}

export function deletePost(slug: string): boolean {
  let deleted = false;
  for (const dir of [POSTS_DIR, DRAFTS_DIR]) {
    const file = fileFor(dir, slug);
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
      deleted = true;
    }
  }
  return deleted;
}

/** Mueve las imágenes de borrador a la carpeta pública del artículo y reescribe sus URLs. */
function moveDraftImages(post: Post): Post {
  const slug = slugify(post.slug || post.title);
  const targetDir = path.join(process.cwd(), 'public', 'articulos', slug);
  const moved = new Set<string>();
  const rewrite = (text: string) =>
    text.replace(DRAFT_IMAGE_URL, (url, name: string) => {
      const source = path.join(DRAFT_IMAGES_DIR, name);
      if (!moved.has(name)) {
        if (!fs.existsSync(source)) return url;
        ensureDir(targetDir);
        fs.copyFileSync(source, path.join(targetDir, name));
        moved.add(name);
      }
      return `/articulos/${slug}/${name}`;
    });

  const result = { ...post, bodyHtml: rewrite(post.bodyHtml), cover: rewrite(post.cover ?? '') };

  // Se borra el original salvo que otro borrador todavía lo use
  const others = listDrafts().filter((d) => d.slug !== slug);
  for (const name of moved) {
    const stillUsed = others.some((d) => `${d.bodyHtml} ${d.cover}`.includes(`/borradores/${name}`));
    if (!stillUsed) fs.rmSync(path.join(DRAFT_IMAGES_DIR, name), { force: true });
  }
  return result;
}

/**
 * Guarda como borrador o publicado. El artículo vive en una sola carpeta, así que
 * también se elimina la versión anterior (otro estado u otro slug).
 */
export function savePost(post: Post, status: PostStatus, previousSlug?: string): Post {
  const slug = slugify(post.slug || post.title);
  const previous = previousSlug ? slugify(previousSlug) : undefined;
  if (slug !== previous && postExists(slug)) {
    throw new Error(`Ya existe otro artículo con el slug "${slug}". Cambia el título o el slug.`);
  }

  const today = new Date().toISOString().split('T')[0];
  const saved =
    status === 'publicado'
      ? write(POSTS_DIR, moveDraftImages({ ...post, slug, publishedAt: post.publishedAt || today }))
      : write(DRAFTS_DIR, { ...post, slug });

  fs.rmSync(fileFor(status === 'publicado' ? DRAFTS_DIR : POSTS_DIR, slug), { force: true });
  if (previous && previous !== slug) deletePost(previous);
  return saved;
}
