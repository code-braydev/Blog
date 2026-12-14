import type { Post, PostStatus } from '../../lib/posts';

export type EditorPost = Post & { status: PostStatus };

export interface PostDraft {
  slug: string;
  title: string;
  description: string;
  tags: string[];
  cover: string;
  status: PostStatus;
  previousSlug?: string;
  publishedAt: string;
  bodyHtml: string;
  seoTitle?: string;
  keywords?: string[];
  coverAlt?: string;
  faq?: Post['faq'];
}

export interface AiPanelResult {
  kind: 'text' | 'html' | 'titles' | 'seo';
  content?: string;
  titles?: string[];
  seo?: { description?: string; slug?: string; tags?: string[] };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
  listPosts: () => request<EditorPost[]>('/__api/posts'),

  savePost: (post: PostDraft) =>
    request<{ post: Post }>('/__api/posts', {
      method: 'POST',
      body: JSON.stringify(post),
    }),

  deletePost: (slug: string) =>
    request<{ deleted: boolean }>('/__api/posts', {
      method: 'DELETE',
      body: JSON.stringify({ slug }),
    }),

  uploadImage: (dataUrl: string, filename: string, slug: string, status: PostStatus) =>
    request<{ url: string }>('/__api/upload', {
      method: 'POST',
      body: JSON.stringify({ data: dataUrl, filename, slug, status }),
    }),

  ai: (payload: { messages?: { role: 'user' | 'assistant'; text: string }[]; action: string; title?: string; description?: string; bodyHtml?: string; tags?: string[] }) =>
    request<{ result: AiPanelResult }>('/__api/ai', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  publish: (message?: string) =>
    request<{ ok: boolean; message: string; branch?: string; pushed?: boolean }>('/__api/publish', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  publishStatus: () =>
    request<{ dirty: boolean; branch?: string; remote?: string }>('/__api/publish', { method: 'GET' }),
};

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function normalizeSlug(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}
