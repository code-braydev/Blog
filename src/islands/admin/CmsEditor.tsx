import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Youtube from '@tiptap/extension-youtube';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';

import { api, fileToDataUrl, normalizeSlug, type EditorPost, type PostDraft } from './api';
import { EditorToolbar } from './EditorToolbar';
import { AiChat, type AiContext } from './AiChat';
import { PostList } from './PostList';
import type { PostStatus } from '../../lib/posts';

export function CmsEditor() {
  const [posts, setPosts] = useState<EditorPost[]>([]);
  const [currentSlug, setCurrentSlug] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [cover, setCover] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [keywords, setKeywords] = useState('');
  const [coverAlt, setCoverAlt] = useState('');
  // Sin campo en el editor: se conserva tal cual al volver a guardar
  const [faq, setFaq] = useState<PostDraft['faq']>(undefined);
  const [status, setStatus] = useState<PostStatus>('borrador');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [publishInfo, setPublishInfo] = useState<{ dirty: boolean; branch?: string; remote?: string } | null>(null);
  const [publishing, setPublishing] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  // Cambia al abrir otro artículo, para que el chat no aplique cosas del anterior
  const [chatSession, setChatSession] = useState(0);
  const titleRef = useRef<HTMLInputElement>(null);

  const slugTouched = useRef(false);
  // El editor guarda los manejadores de pegar/soltar del primer render: leen de aquí
  const current = useRef<{ slug: string | null; status: PostStatus }>({ slug: null, status: 'borrador' });
  current.current = { slug: currentSlug, status };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      Image,
      Youtube.configure({ width: 640, height: 385, allowFullscreen: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: 'Empieza a escribir… el título y los demás datos los llenas después, abajo.',
      }),
      CharacterCount,
    ],
    editorProps: {
      attributes: {
        class: 'tiptap',
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length) {
          event.preventDefault();
          files.forEach((f) => uploadAndInsert(f));
          return true;
        }
        return false;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length) {
          event.preventDefault();
          files.forEach((f) => uploadAndInsert(f));
          return true;
        }
        return false;
      },
    },
  });

  const uploadImage = async (file: File) => {
    const dataUrl = await fileToDataUrl(file);
    const { slug: s, status: st } = current.current;
    const { url } = await api.uploadImage(dataUrl, file.name, s ?? '', st);
    return url;
  };

  const uploadAndInsert = async (file: File) => {
    try {
      const url = await uploadImage(file);
      editor?.chain().focus().setImage({ src: url, alt: file.name }).run();
    } catch (e) {
      setNotice({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    }
  };

  const refreshPosts = async () => {
    try {
      const list = await api.listPosts();
      setPosts(list);
    } catch (e) {
      setNotice({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    }
  };

  const refreshPublishStatus = async () => {
    try {
      setPublishInfo(await api.publishStatus());
    } catch {
      setPublishInfo(null);
    }
  };

  useEffect(() => {
    refreshPosts();
    refreshPublishStatus();
  }, []);

  const handleTitleChange = (v: string) => {
    setTitle(v);
    if (!slugTouched.current) setSlug(v.trim() ? normalizeSlug(v) : '');
  };

  const newPost = () => {
    setCurrentSlug(null);
    setTitle('');
    setSlug('');
    setDescription('');
    setTags('');
    setCover('');
    setSeoTitle('');
    setKeywords('');
    setCoverAlt('');
    setFaq(undefined);
    setStatus('borrador');
    slugTouched.current = false;
    setChatSession((n) => n + 1);
    setNotice(null);
    editor?.commands.setContent('');
  };

  const loadPost = (post: EditorPost) => {
    setCurrentSlug(post.slug);
    setTitle(post.title);
    setSlug(post.slug.startsWith('borrador-') ? '' : post.slug);
    setDescription(post.description === post.title ? '' : post.description);
    setTags(post.tags.join(', '));
    setCover(post.cover ?? '');
    setSeoTitle(post.seoTitle ?? '');
    setKeywords(post.keywords?.join(', ') ?? '');
    setCoverAlt(post.coverAlt ?? '');
    setFaq(post.faq);
    setStatus(post.status);
    slugTouched.current =
      post.status === 'publicado' ||
      !(post.slug === normalizeSlug(post.title) || post.slug.startsWith('borrador-'));
    setChatSession((n) => n + 1);
    setNotice(null);
    editor?.commands.setContent(post.bodyHtml || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (slugToDelete: string) => {
    if (!window.confirm(`¿Eliminar el artículo "${slugToDelete}"? Esta acción no se puede deshacer.`)) return;
    try {
      await api.deletePost(slugToDelete);
      if (currentSlug === slugToDelete) newPost();
      await refreshPosts();
      setNotice({ type: 'ok', text: 'Artículo eliminado.' });
    } catch (e) {
      setNotice({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    }
  };

  const showError = (e: unknown) =>
    setNotice({ type: 'err', text: e instanceof Error ? e.message : String(e) });

  /** Guarda en disco con el estado indicado. Devuelve el slug, o null si no se pudo. */
  const save = async (target: PostStatus): Promise<string | null> => {
    if (!title.trim() && !(editor?.getHTML() ?? '').replace(/<[^>]*>/g, '').trim()) {
      setNotice({ type: 'err', text: 'Escribe al menos un título o algo de contenido.' });
      return null;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload: PostDraft = {
        slug: slug.trim() || (title.trim() ? normalizeSlug(title) : ''),
        previousSlug: currentSlug ?? undefined,
        title: title.trim(),
        description: description.trim(),
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
        cover: cover.trim(),
        status: target,
        publishedAt: posts.find((p) => p.slug === currentSlug)?.publishedAt ?? '',
        bodyHtml: editor?.getHTML() ?? '',
        seoTitle: seoTitle.trim(),
        keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean),
        coverAlt: coverAlt.trim(),
        faq,
      };
      const { post } = await api.savePost(payload);
      if (target === 'publicado') slugTouched.current = true;
      setCurrentSlug(post.slug);
      setSlug(post.slug.startsWith('borrador-') ? '' : post.slug);
      setDescription(post.description === post.title ? '' : post.description);
      setStatus(target);
      // Al publicar, las imágenes cambian de carpeta: recargar sus URLs
      setCover(post.cover ?? '');
      if (target === 'publicado' && payload.bodyHtml.includes('/borradores/')) editor?.commands.setContent(post.bodyHtml);
      await refreshPosts();
      await refreshPublishStatus();
      return post.slug;
    } catch (e) {
      showError(e);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    if (
      status === 'publicado' &&
      !window.confirm('Este artículo está publicado. Si lo pasas a borrador, saldrá del sitio la próxima vez que subas cambios. ¿Continuar?')
    ) return;
    const saved = await save('borrador');
    if (saved) setNotice({ type: 'ok', text: `Borrador guardado solo en tu PC: ${saved}` });
  };

  const handlePreview = async () => {
    // La pestaña se abre antes de guardar para que el navegador no la bloquee
    const tab = window.open('', '_blank');
    const saved = await save(status);
    if (!saved) tab?.close();
    else if (tab) tab.location.href = `/admin/vista/${saved}`;
    else setNotice({ type: 'err', text: `Permite las ventanas emergentes o abre /admin/vista/${saved}` });
  };

  const pushChanges = async () => {
    setPublishing(true);
    try {
      const res = await api.publish();
      setNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
      await refreshPublishStatus();
    } catch (e) {
      showError(e);
    } finally {
      setPublishing(false);
    }
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      setNotice({ type: 'err', text: 'Antes de publicar, ponle un título.' });
      titleRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      titleRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!window.confirm('¿Publicar este artículo en internet?')) return;
    if (await save('publicado')) await pushChanges();
  };

  const aiContext = (): AiContext => ({
    title,
    description,
    bodyHtml: editor?.getHTML() ?? '',
    tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
  });

  // Etiquetas ya usadas, para reutilizarlas en vez de escribirlas distinto
  const currentTags = tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  const tagSuggestions = [...new Set(posts.flatMap((p) => p.tags))]
    .filter((t) => !currentTags.includes(t.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  const addTag = (tag: string) =>
    setTags((prev) => [...prev.split(',').map((t) => t.trim()).filter(Boolean), tag].join(', '));

  const charCount = editor ? (editor.storage.characterCount as { characters: () => number }).characters() : 0;

  return (
    <div className={`cms-root ${chatOpen ? 'chat-open' : ''}`}>
      <div className="topbar">
        <span className={`state ${status}`}>
          {status === 'borrador' ? 'Borrador · solo en tu PC' : 'Publicado'}
        </span>
        <div className="top-actions">
          <button type="button" className="btn-ghost" onClick={handleSaveDraft} disabled={saving || publishing}>
            {saving ? 'Guardando…' : 'Guardar borrador'}
          </button>
          <button type="button" className="btn-secondary" onClick={handlePreview} disabled={saving || publishing}>
            Vista previa
          </button>
          <button type="button" className="btn-share" onClick={handlePublish} disabled={saving || publishing}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
            </svg>
            {publishing ? 'Publicando…' : 'Publicar'}
          </button>
        </div>
      </div>

      {notice && (
        <div className={`notice ${notice.type}`} role="status">
          {notice.text}
          <button type="button" className="notice-close" onClick={() => setNotice(null)}>
            ✕
          </button>
        </div>
      )}

      <div className="cms">
        <aside className="cms-side">
          <PostList posts={posts} currentSlug={currentSlug} onSelect={loadPost} onDelete={handleDelete} onNew={newPost} />

          <div className="side-block">
            <p className="publish-status">
              {publishInfo?.remote ? publishInfo.dirty ? 'Hay cambios sin subir.' : 'Todo subido.' : 'GitHub sin conectar.'}
            </p>
            <button type="button" className="mini-btn" onClick={pushChanges} disabled={publishing || saving}>
              {publishing ? 'Subiendo…' : 'Subir cambios pendientes'}
            </button>
          </div>
        </aside>

        <div className="cms-main">
          <div>
            <EditorToolbar
              editor={editor}
              onUploadImage={uploadImage}
              onError={(m) => setNotice({ type: 'err', text: m })}
            />

            <div className="editor-shell">
              <EditorContent editor={editor} />
              <div className="editor-foot">
                <span>{charCount} caracteres</span>
              </div>
            </div>
          </div>

        <section className="meta-form">
          <h2 className="meta-title">Detalles <span>llénalos cuando termines</span></h2>
          <div className="field">
            <label htmlFor="f-title">Título</label>
            <input
              id="f-title"
              ref={titleRef}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="El título de tu artículo"
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="f-tags">Etiquetas (separadas por coma)</label>
              <input
                id="f-tags"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Programación, Educación, Poemas"
              />
              {tagSuggestions.length > 0 && (
                <div className="tag-suggestions">
                  {tagSuggestions.map((t) => (
                    <button key={t} type="button" className="mini-btn" onClick={() => addTag(t)}>
                      + {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="f-cover">Portada (URL de imagen)</label>
              <input
                id="f-cover"
                value={cover}
                onChange={(e) => setCover(e.target.value)}
                placeholder="https://… (opcional)"
              />
              <label htmlFor="f-cover-alt">Texto alternativo de la portada</label>
              <input
                id="f-cover-alt"
                value={coverAlt}
                onChange={(e) => setCoverAlt(e.target.value)}
                placeholder="Qué se ve en la imagen"
              />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="f-seo-title">Título para Google ({seoTitle.length}/60)</label>
              <input
                id="f-seo-title"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder={title || 'Si lo dejas vacío, se usa el título'}
              />
            </div>
            <div className="field">
              <label htmlFor="f-keywords">Palabras clave (separadas por coma)</label>
              <input
                id="f-keywords"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="migrar a typescript, tsconfig"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="f-desc">Resumen (opcional)</label>
            <textarea
              id="f-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder={title || 'Si lo dejas vacío, se usa el título'}
            />
            <small className="hint">Es la frase que sale bajo el título en Google y al compartir el enlace.</small>
          </div>

          <div className="field">
              <label htmlFor="f-slug">Dirección del enlace (se genera sola)</label>
              <input
                id="f-slug"
                value={slug}
                onChange={(e) => {
                  slugTouched.current = true;
                  setSlug(normalizeSlug(e.target.value));
                }}
                placeholder="mi-articulo"
              />
          </div>

        </section>
        </div>
      </div>

      {!chatOpen && (
        <button type="button" className="chat-fab" onClick={() => setChatOpen(true)}>
          ✨ Asistente
        </button>
      )}
      <AiChat
        key={chatSession}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        getContext={aiContext}
        onInsert={(html) => {
          editor?.chain().focus().insertContent(html).run();
          setNotice({ type: 'ok', text: 'Texto insertado donde estaba el cursor.' });
        }}
        onApplyGrammar={(html) => {
          if (!editor) return;
          editor.commands.setContent(html, true);
          setNotice({ type: 'ok', text: 'Corrección aplicada. Usa Ctrl+Z para deshacer.' });
        }}
        onPickTitle={handleTitleChange}
        onApplySeo={(seo) => {
          if (seo.description) setDescription(seo.description);
          if (seo.slug && !slugTouched.current) {
            setSlug(normalizeSlug(seo.slug));
            slugTouched.current = true;
          }
          if (seo.tags?.length) setTags(seo.tags.join(', '));
          setNotice({ type: 'ok', text: 'Datos aplicados. Revísalos en Detalles.' });
        }}
      />

      <style>{`
        .cms-root { display: grid; gap: 0.8rem; transition: padding 160ms ease; }
        .topbar { position: sticky; top: 4rem; z-index: 30; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; height: 3.5rem; background: var(--color-cream); border-bottom: 1px solid var(--color-line); }
        .state { font-size: 0.78rem; font-weight: 700; padding: 0.25rem 0.7rem; border-radius: 999px; border: 1px solid var(--color-line-strong); color: var(--color-muted); }
        .state.publicado { border-color: var(--color-brand-500); color: var(--color-brand-400); }
        .top-actions { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; }
        .btn-share { display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.55rem 1.2rem; border-radius: 999px; border: none; background: linear-gradient(100deg, var(--color-brand-600), var(--color-accent)); color: #fff; font-weight: 800; cursor: pointer; box-shadow: 0 8px 20px -10px var(--color-brand-500); }
        .btn-share:disabled { opacity: 0.6; cursor: wait; }
        .chat-fab { position: fixed; right: 1.2rem; bottom: 1.2rem; z-index: 55; padding: 0.8rem 1.2rem; border-radius: 999px; border: none; background: var(--color-brand-600); color: #fff; font-weight: 800; cursor: pointer; box-shadow: 0 12px 28px -10px #000; }
        .meta-title { margin: 0; font-size: 0.95rem; font-weight: 800; color: var(--color-ink-strong); display: flex; align-items: baseline; gap: 0.5rem; }
        .meta-title span, .hint { font-size: 0.76rem; font-weight: 400; color: var(--color-muted); }
        @media (min-width: 1100px) { .cms-root.chat-open { padding-right: 380px; } }
        .cms { display: grid; grid-template-columns: 280px 1fr; gap: 1.2rem; align-items: start; }
        .cms-side { min-width: 0; grid-template-columns: minmax(0, 1fr); display: grid; gap: 0.6rem; position: sticky; top: 8rem; }
        .side-block { border: 1px solid var(--color-line); border-radius: 0.9rem; background: var(--color-surface); padding: 0.8rem; display: grid; gap: 0.6rem; }
        .mini-btn { border: 1px solid var(--color-line-strong); background: var(--color-surface-2); border-radius: 0.5rem; padding: 0.25rem 0.6rem; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
        .mini-btn:hover { border-color: var(--color-brand-400); }
        .publish-status { font-size: 0.78rem; color: var(--color-muted); margin: 0; }
        .cms-main { display: grid; gap: 0.9rem; min-width: 0; }
        .notice { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.7rem 0.9rem; border-radius: 0.7rem; font-size: 0.88rem; }
        .notice.ok { background: rgba(5,150,105,0.1); border: 1px solid rgba(5,150,105,0.3); color: #047857; }
        .notice.err { background: rgba(220,38,38,0.08); border: 1px solid rgba(220,38,38,0.3); color: #b91c1c; }
        .notice-close { border: none; background: transparent; cursor: pointer; color: inherit; }
        .meta-form { display: grid; gap: 0.75rem; border: 1px solid var(--color-line); border-radius: 0.9rem; background: var(--color-surface); padding: 0.9rem; }
        .field { display: grid; gap: 0.3rem; align-content: start; }
        .field label { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-muted); }
        .field input, .field textarea { border: 1px solid var(--color-line); background: var(--color-surface); border-radius: 0.55rem; padding: 0.5rem 0.7rem; font-size: 0.95rem; font-family: inherit; color: var(--color-ink); width: 100%; box-sizing: border-box; }
        .field input:focus, .field textarea:focus { outline: none; border-color: var(--color-brand-500); box-shadow: 0 0 0 3px color-mix(in oklab, var(--color-brand-500) 18%, transparent); }
        .tag-suggestions { display: flex; flex-wrap: wrap; gap: 0.35rem; }
        .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
        .editor-shell { border: 1px solid var(--color-line); border-radius: 0 0 0.9rem 0.9rem; background: var(--color-surface); }
        .editor-foot { display: flex; align-items: center; justify-content: space-between; gap: 0.7rem; padding: 0.5rem 0.9rem; border-top: 1px solid var(--color-line); font-size: 0.78rem; color: var(--color-muted); }
        .btn-secondary { padding: 0.6rem 1.1rem; border-radius: 0.65rem; border: 1px solid var(--color-line-strong); background: var(--color-surface); color: var(--color-ink); font-weight: 700; cursor: pointer; }
        .btn-ghost { padding: 0.6rem 1rem; border-radius: 0.65rem; border: 1px solid transparent; background: transparent; color: var(--color-muted); font-weight: 700; cursor: pointer; }
        .btn-secondary:disabled, .btn-ghost:disabled { opacity: 0.6; cursor: wait; }
        .tiptap { min-height: 480px; padding: 1.2rem 1.1rem; font-family: var(--font-serif); font-size: 1.05rem; line-height: 1.8; color: var(--color-ink); outline: none; }
        .tiptap p { margin: 0 0 1rem; }
        .tiptap h2, .tiptap h3 { font-family: var(--font-display); color: var(--color-ink-strong); margin: 1.4rem 0 0.7rem; }
        .tiptap h2 { font-size: 1.5rem; } .tiptap h3 { font-size: 1.2rem; }
        .tiptap ul { padding-left: 1.4rem; } .tiptap ol { padding-left: 1.4rem; }
        .tiptap blockquote { border-left: 3px solid var(--color-brand-400); padding-left: 1rem; margin: 1rem 0; color: var(--color-muted); font-style: italic; }
        .tiptap pre { background: var(--color-surface-2); border: 1px solid var(--color-line); border-radius: 0.6rem; padding: 0.9rem; font-family: var(--font-mono); font-size: 0.85rem; overflow-x: auto; }
        .tiptap a { color: var(--color-brand-600); text-decoration: underline; }
        .tiptap table { border-collapse: collapse; width: 100%; margin: 1rem 0; font-family: var(--font-display); font-size: 0.9rem; }
        .tiptap th, .tiptap td { border: 1px solid var(--color-line-strong); padding: 0.5rem 0.7rem; position: relative; }
        .tiptap th { background: var(--color-surface-2); font-weight: 700; }
        .tiptap .selectedCell:after { content: ""; position: absolute; inset: 0; background: color-mix(in oklab, var(--color-brand-500) 20%, transparent); pointer-events: none; }
        .tiptap .column-resize-handle { position: absolute; right: -2px; top: 0; bottom: 0; width: 4px; background: var(--color-brand-500); cursor: col-resize; }
        .tiptap .resize-cursor { cursor: col-resize; }
        .tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; color: var(--color-muted); opacity: 0.55; pointer-events: none; height: 0; font-family: var(--font-display); font-size: 0.98rem; }
        .tiptap img { max-width: 100%; height: auto; border-radius: 0.6rem; }
        .tiptap iframe { max-width: 100%; aspect-ratio: 16/9; border-radius: 0.6rem; border: 1px solid var(--color-line); }
        .tiptap ul[data-type="taskList"] { list-style: none; padding-left: 0.2rem; }
        .tiptap ul[data-type="taskList"] li { display: flex; gap: 0.5rem; }
        .tiptap ul[data-type="taskList"] input { accent-color: var(--color-brand-500); }
        @media (max-width: 640px) {
          .state { display: none; }
          .top-actions button { white-space: nowrap; padding: 0.45rem 0.6rem; font-size: 0.82rem; }
        }
        @media (max-width: 900px) {
          .cms { grid-template-columns: minmax(0, 1fr) !important; }
          .cms { grid-template-columns: 1fr; }
          .cms-side { position: static; }
          .field-row { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
}
