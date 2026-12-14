import { defineMiddleware } from 'astro:middleware';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { savePost, listPosts, listDrafts, deletePost } from './lib/posts';
import { sanitizeArticleHtml } from './lib/sanitize';
import { runAi, type AiRequest, type AiResult } from './lib/ai';
import { publishToGit, publishStatus } from './lib/publish';
import type { Post, PostStatus } from './lib/posts';

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

const error = (msg: string, status = 400): Response => json({ error: msg }, status);

const UPLOADS_ROOT = path.join(process.cwd(), 'public', 'articulos');

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

type UploadBody = { data?: string; filename?: string; slug?: string; status?: PostStatus };

function handleUpload(body: UploadBody): Response {
  if (!body.data) return error('Falta el campo data (dataURL).');

  const match = /^data:([^;,]+)?(;base64)?,(.+)$/.exec(body.data);
  if (!match) return error('Formato de imagen inválido.');
  const mime = match[1] || 'image/png';
  const base64 = match[3];
  const ext = mime.split('/')[1]?.split('+')[0] || 'png';

  const original = body.filename || 'imagen';
  const safeBase = original.replace(/[^a-z0-9._-]/gi, '').replace(/\.[a-z0-9]+$/i, '') || 'img';
  const name = `${safeBase.slice(0, 40)}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;

  // Mientras no esté publicado, la imagen va a public/borradores (ignorada por git)
  const slug = body.slug?.replace(/[^a-z0-9-]/gi, '');
  const published = body.status === 'publicado' && slug;
  const dir = published ? path.join(UPLOADS_ROOT, slug) : path.join(process.cwd(), 'public', 'borradores');
  const urlBase = published ? `/articulos/${slug}` : '/borradores';
  ensureDir(dir);

  try {
    fs.writeFileSync(path.join(dir, name), Buffer.from(base64, 'base64'));
  } catch (e) {
    return error(`No se pudo guardar la imagen: ${String(e).slice(0, 200)}`, 500);
  }

  return json({ url: `${urlBase}/${name}`, name });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  const isApi = url.pathname.startsWith('/__api/');

  if (!isApi) return next();

  if (!import.meta.env.DEV) {
    return json({ error: 'No disponible fuera del entorno de desarrollo.' }, 404);
  }

  if (context.request.method !== 'POST' && context.request.method !== 'GET' && context.request.method !== 'DELETE') {
    return error('Método no permitido.', 405);
  }

  const route = url.pathname.replace('/__api', '');

  try {
    // ---- Listado de posts (incluye borradores) ----
    if (route === '/posts' && context.request.method === 'GET') {
      return json([
        ...listDrafts().map((p) => ({ ...p, status: 'borrador' })),
        ...listPosts().map((p) => ({ ...p, status: 'publicado' })),
      ]);
    }

    // ---- Guardar / actualizar post ----
    if (route === '/posts' && context.request.method === 'POST') {
      const body = (await context.request.json()) as Partial<Post> & { status?: PostStatus; previousSlug?: string };
      if (!body.title?.trim() && !body.bodyHtml?.trim()) {
        return error('El artículo debe tener al menos un título o contenido.');
      }
      const status: PostStatus = body.status === 'publicado' ? 'publicado' : 'borrador';
      if (status === 'publicado' && !body.title?.trim()) {
        return error('Ponle un título antes de publicar.');
      }
      const post = savePost(
        {
          slug: body.slug || body.title || `borrador-${Date.now()}`,
          title: body.title?.trim() || '',
          // Sin descripción propia, se usa el título
          description: body.description?.trim() || body.title?.trim() || '',
          publishedAt: body.publishedAt || '',
          updatedAt: new Date().toISOString().split('T')[0],
          tags: Array.isArray(body.tags) ? body.tags.slice(0, 8) : [],
          readingTime: '',
          cover: body.cover?.trim() || '',
          bodyHtml: sanitizeArticleHtml(body.bodyHtml || ''),
          seoTitle: body.seoTitle?.trim() || undefined,
          keywords: Array.isArray(body.keywords) && body.keywords.length ? body.keywords.slice(0, 10) : undefined,
          coverAlt: body.coverAlt?.trim() || undefined,
          faq: Array.isArray(body.faq) && body.faq.length ? body.faq : undefined,
        },
        status,
        body.previousSlug,
      );
      return json({ post });
    }

    // ---- Eliminar post ----
    if (route === '/posts' && context.request.method === 'DELETE') {
      const body = (await context.request.json()) as { slug?: string };
      if (!body.slug) return error('Falta el slug.');
      const deleted = deletePost(body.slug);
      return json({ deleted });
    }

    // ---- Subir imagen ----
    if (route === '/upload' && context.request.method === 'POST') {
      const body = (await context.request.json()) as UploadBody;
      return handleUpload(body);
    }

    // ---- Asistente de IA ----
    if (route === '/ai' && context.request.method === 'POST') {
      const body = (await context.request.json()) as AiRequest;
      const result: AiResult = await runAi(body);
      return json({ result });
    }

    // ---- Publicar (git push -> Vercel) ----
    if (route === '/publish' && context.request.method === 'POST') {
      const body = (await context.request.json().catch(() => ({}))) as { message?: string };
      return json(publishToGit({ message: body.message }));
    }

    if (route === '/publish' && context.request.method === 'GET') {
      return json(publishStatus());
    }

    return error('Ruta de API desconocida.', 404);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return json({ error: msg }, 500);
  }
});