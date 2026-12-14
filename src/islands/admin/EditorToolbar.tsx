import { useRef, useState, useEffect } from 'react';
import type { Editor } from '@tiptap/react';

interface Props {
  editor: Editor | null;
  onUploadImage: (file: File) => Promise<string>;
  onError: (msg: string) => void;
}

const COLORS = ['#7c5cff', '#a855f7', '#b91c1c', '#047857', '#b45309', '#0f766e'];

function ToolButton({
  onClick,
  active,
  title,
  disabled,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  title: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`tb ${active ? 'tb-active' : ''}`}
    >
      {children}
    </button>
  );
}

export function EditorToolbar({ editor, onUploadImage, onError }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [, force] = useState(0);

  useEffect(() => {
    if (!editor) return;
    const fn = () => force((n) => n + 1);
    editor.on('transaction', fn);
    return () => {
      editor.off('transaction', fn);
    };
  }, [editor]);

  if (!editor) return null;

  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('URL del enlace:', prev || 'https://');
    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: url, target: '_blank', rel: 'noopener noreferrer' })
      .run();
  };

  const insertYoutube = () => {
    const input = window.prompt('URL o ID del video de YouTube:');
    if (!input) return;
    try {
      editor.chain().focus().setYoutubeVideo({ src: input.trim() }).run();
    } catch (e) {
      onError('No se pudo insertar el video de YouTube.');
    }
  };

  const insertTable = () => {
    editor
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
      .run();
  };

  const pickColor = (color: string) => {
    editor.chain().focus().setColor(color).run();
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const url = await onUploadImage(file);
      editor.chain().focus().setImage({ src: url }).run();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="toolbar">
      <div className="tb-group">
        <ToolButton onClick={() => editor.chain().focus().undo().run()} title="Deshacer" disabled={!editor.can().undo()}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().redo().run()} title="Rehacer" disabled={!editor.can().redo()}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
        </ToolButton>
      </div>

      <div className="tb-group">
        <ToolButton onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} title="Negrita">
          <b>B</b>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} title="Cursiva">
          <i>I</i>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} title="Subrayado">
          <u>U</u>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} title="Tachado">
          <s>S</s>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive('highlight')} title="Resaltar">
          <span className="hl">Abc</span>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive('code')} title="Código inline">
          {'<>'}
        </ToolButton>
      </div>

      <div className="tb-group tb-headings">
        <ToolButton onClick={() => editor.chain().focus().setParagraph().run()} active={editor.isActive('paragraph')} title="Párrafo">¶</ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} title="Subtítulo H2">H2</ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })} title="Sección H3">H3</ToolButton>
      </div>

      <div className="tb-group">
        <ToolButton onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} title="Lista con viñetas">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4" cy="6" r="1" fill="currentColor" /><circle cx="4" cy="12" r="1" fill="currentColor" /><circle cx="4" cy="18" r="1" fill="currentColor" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} title="Lista numerada">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 6h11M10 12h11M10 18h11" /><path d="M4 5l2 1v4M4 9h2M5 14c-1 1-2 1.5-2 2h3" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')} title="Lista de tareas">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
        </ToolButton>
      </div>

      <div className="tb-group">
        <ToolButton onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} title="Cita">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 6C5 6 3 8 3 10.5S5 15 7.5 15c0 2-1 3.5-3 4.5l1.5 2c3-1.5 5-5 5-9C11 8 9.5 6 7.5 6zm9 0C14 6 12 8 12 10.5S14 15 16.5 15c0 2-1 3.5-3 4.5l1.5 2c3-1.5 5-5 5-9C20 8 18.5 6 16.5 6z" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive('codeBlock')} title="Bloque de código">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 9l-3 3 3 3M16 9l3 3-3 3M13 6l-2 12" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Línea horizontal">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h18" /></svg>
        </ToolButton>
      </div>

      <div className="tb-group">
        <ToolButton onClick={setLink} active={editor.isActive('link')} title="Insertar / editar enlace">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
        </ToolButton>
        <ToolButton onClick={() => fileRef.current?.click()} title="Subir imagen">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></svg>
        </ToolButton>
        <ToolButton onClick={insertYoutube} title="Insertar video de YouTube">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-2C18.88 4 12 4 12 4s-6.88 0-8.59.46a2.78 2.78 0 0 0-1.95 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.41 19c1.71.46 8.59.46 8.59.46s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.95-1.92 29 29 0 0 0 .46-5.33 29 29 0 0 0-.46-5.33zM9.75 15.02V8.48l5.75 3.27z" /></svg>
        </ToolButton>
      </div>

      <div className="tb-group">
        <ToolButton onClick={() => editor.chain().focus().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })} title="Alinear izquierda">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M3 12h12M3 18h16" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })} title="Centrar">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M6 12h12M4 18h16" /></svg>
        </ToolButton>
        <ToolButton onClick={() => editor.chain().focus().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })} title="Alinear derecha">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M9 12h12M5 18h16" /></svg>
        </ToolButton>
      </div>

      <div className="tb-group">
        <ToolButton onClick={insertTable} active={editor.isActive('table')} title="Insertar tabla">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></svg>
        </ToolButton>
        {COLORS.map((c) => (
          <ToolButton key={c} onClick={() => pickColor(c)} active={editor.isActive('textStyle', { color: c })} title={`Color de texto ${c}`}>
            <span className="color-dot" style={{ background: c }} />
          </ToolButton>
        ))}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <style>{`
        .toolbar { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; padding: 0.55rem; border: 1px solid var(--color-line); border-bottom: none; border-radius: 0.9rem 0.9rem 0 0; background: var(--color-surface-2); position: sticky; top: 7.5rem; z-index: 20; }
        .tb-group { display: flex; gap: 0.15rem; padding-right: 0.4rem; border-right: 1px solid var(--color-line); }
        .tb-group:last-child { border-right: none; padding-right: 0; }
        .tb { display: inline-flex; align-items: center; justify-content: center; min-width: 2rem; height: 2rem; padding: 0 0.35rem; border-radius: 0.45rem; border: 1px solid transparent; background: transparent; color: var(--color-ink); font-size: 0.85rem; font-weight: 600; cursor: pointer; transition: all 120ms ease; }
        .tb:hover { background: var(--color-surface); border-color: var(--color-line); }
        .tb-active { background: var(--color-brand-600); border-color: var(--color-brand-600); color: #fff; }
        .tb:disabled { opacity: 0.4; cursor: not-allowed; }
        .hl { font-size: 0.72rem; background: var(--color-accent); color: #fff; padding: 0.05rem 0.25rem; border-radius: 0.2rem; }
        .color-dot { display: inline-block; width: 0.85rem; height: 0.85rem; border-radius: 50%; border: 1px solid rgba(0,0,0,0.15); }
        .tb-headings { font-family: var(--font-display); }
      `}</style>
    </div>
  );
}
