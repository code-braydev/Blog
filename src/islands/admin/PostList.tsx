import { useState } from 'react';
import type { EditorPost } from './api';

interface Props {
  posts: EditorPost[];
  currentSlug: string | null;
  onSelect: (post: EditorPost) => void;
  onDelete: (slug: string) => void;
  onNew: () => void;
}

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Para que "programacion" encuentre "Programación"
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function PostList({ posts, currentSlug, onSelect, onDelete, onNew }: Props) {
  const [query, setQuery] = useState('');
  const [showPublished, setShowPublished] = useState(false);

  const q = fold(query.trim());
  const matches = posts.filter(
    (p) => !q || fold(`${p.title} ${p.tags.join(' ')} ${plain(p.bodyHtml)}`).includes(q),
  );
  const drafts = matches.filter((p) => p.status === 'borrador');
  const published = matches.filter((p) => p.status === 'publicado');

  const card = (p: EditorPost) => (
    <li key={p.slug} className={`pl-card ${currentSlug === p.slug ? 'active' : ''}`}>
      <button type="button" className="pl-open" onClick={() => onSelect(p)}>
        <span className="pl-avatar" aria-hidden="true">
          {p.cover ? <img src={p.cover} alt="" /> : (p.title.trim()[0] ?? '✎').toUpperCase()}
        </span>
        <span className="pl-text">
          <span className="pl-row">
            <strong>{p.title || 'Sin título'}</strong>
            <time>{(p.publishedAt || p.updatedAt || '').slice(5)}</time>
          </span>
          <span className="pl-snippet">{plain(p.bodyHtml) || 'Sin contenido todavía'}</span>
        </span>
      </button>
      <button type="button" className="pl-del" title="Eliminar" aria-label={`Eliminar ${p.title}`} onClick={() => onDelete(p.slug)}>
        ✕
      </button>
    </li>
  );

  return (
    <div className="pl">
      <div className="pl-top">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔍 Buscar…" aria-label="Buscar artículos" />
        <button type="button" className="mini-btn" onClick={onNew}>+ Nuevo</button>
      </div>

      <h2 className="pl-head">Pendientes <span>{drafts.length}</span></h2>
      {drafts.length ? <ul>{drafts.map(card)}</ul> : <p className="pl-empty">{q ? 'Sin resultados.' : 'Nada pendiente.'}</p>}

      <button
        type="button"
        className="pl-head pl-toggle"
        aria-expanded={showPublished || Boolean(q)}
        onClick={() => setShowPublished((v) => !v)}
      >
        {showPublished || q ? '▾' : '▸'} Publicados <span>{published.length}</span>
      </button>
      {(showPublished || q) && (published.length ? <ul>{published.map(card)}</ul> : <p className="pl-empty">Sin resultados.</p>)}

      <style>{`
        .pl { border: 1px solid var(--color-line); border-radius: 0.9rem; background: var(--color-surface); padding: 0.6rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; max-height: calc(100vh - 17rem); min-height: 14rem; overflow-y: auto; align-content: start; }
        .pl-top { display: flex; gap: 0.4rem; }
        .pl-top input { flex: 1; min-width: 0; border: 1px solid var(--color-line); border-radius: 999px; background: var(--color-surface-2); color: var(--color-ink); padding: 0.4rem 0.8rem; font: inherit; font-size: 0.85rem; }
        .pl ul { list-style: none; margin: 0; padding: 0; }
        .pl-head { margin: 0.2rem 0 0; display: flex; align-items: center; gap: 0.4rem; font-size: 0.75rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: var(--color-muted); }
        .pl-head span { background: var(--color-surface-2); border-radius: 999px; padding: 0 0.45rem; }
        .pl-toggle { border: none; border-top: 1px solid var(--color-line); background: none; cursor: pointer; padding: 0.7rem 0 0.2rem; }
        .pl-empty { margin: 0; font-size: 0.8rem; color: var(--color-muted); }
        .pl-card { display: flex; align-items: center; border-radius: 0.7rem; }
        .pl-card:hover, .pl-card.active { background: var(--color-surface-2); }
        .pl-open { flex: 1; min-width: 0; display: flex; gap: 0.6rem; align-items: center; text-align: left; background: none; border: none; padding: 0.5rem 0.4rem; cursor: pointer; color: var(--color-ink); }
        .pl-avatar { flex: none; width: 2.6rem; height: 2.6rem; border-radius: 50%; overflow: hidden; display: grid; place-items: center; font-weight: 800; color: #fff; background: linear-gradient(135deg, var(--color-brand-500), var(--color-accent)); }
        .pl-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .pl-text { min-width: 0; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); }
        .pl-row { display: flex; justify-content: space-between; gap: 0.4rem; }
        .pl-row strong { font-size: 0.88rem; color: var(--color-ink-strong); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pl-row time { font-size: 0.68rem; color: var(--color-muted); flex: none; }
        .pl-snippet { font-size: 0.78rem; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pl-del { border: none; background: none; color: var(--color-muted); cursor: pointer; padding: 0.4rem; opacity: 0.35; }
        .pl-card:hover .pl-del, .pl-del:focus-visible { opacity: 1; }
        .pl-del:hover { color: #dc2626; }
      `}</style>
    </div>
  );
}
