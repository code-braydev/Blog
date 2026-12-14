import { useEffect, useRef, useState } from 'react';
import { api, type AiPanelResult } from './api';

export interface AiContext {
  title: string;
  description: string;
  bodyHtml: string;
  tags: string[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  getContext: () => AiContext;
  onInsert: (html: string) => void;
  onApplyGrammar: (html: string) => void;
  onPickTitle: (title: string) => void;
  onApplySeo: (seo: NonNullable<AiPanelResult['seo']>) => void;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  result?: AiPanelResult;
  failed?: boolean;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Convierte el Markdown sencillo que devuelve la IA en HTML para el editor. */
export function mdToHtml(md: string): string {
  const blocks: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let code: string[] | null = null;
  const flushList = () => {
    if (list) blocks.push(`<${list.tag}>${list.items.map((li) => `<li>${li}</li>`).join('')}</${list.tag}>`);
    list = null;
  };

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[(.+?)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  for (const raw of md.split('\n')) {
    const line = raw.trimEnd();
    if (line.trim().startsWith('```')) {
      flushList();
      if (code) {
        blocks.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
        code = null;
      } else code = [];
      continue;
    }
    if (code) {
      code.push(raw);
      continue;
    }
    if (!line.trim()) {
      flushList();
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      flushList();
      const level = heading[1].length === 3 ? 'h3' : 'h2';
      blocks.push(`<${level}>${inline(heading[2])}</${level}>`);
      continue;
    }
    const item = line.match(/^(?:([-*•])|\d+[.)])\s+(.*)$/);
    if (item) {
      const tag = item[1] ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      list.items.push(inline(item[2]));
      continue;
    }
    flushList();
    blocks.push(`<p>${inline(line)}</p>`);
  }
  flushList();
  if (code) blocks.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
  return blocks.join('');
}

const QUICK = [
  { action: 'grammar', label: 'Corregir gramática' },
  { action: 'titles', label: 'Sugerir títulos' },
  { action: 'seo', label: 'Descripción y etiquetas' },
] as const;

export function AiChat({ open, onClose, getContext, onInsert, onApplyGrammar, onPickTitle, onApplySeo }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, busy]);

  const ask = async (label: string, action: 'chat' | (typeof QUICK)[number]['action']) => {
    const history = [...messages, { role: 'user' as const, text: label }];
    setMessages(history);
    setBusy(true);
    try {
      const { result } = await api.ai({
        action,
        ...getContext(),
        messages: history.filter((m) => !m.failed).map(({ role, text }) => ({ role, text })),
      });
      const text =
        result.kind === 'titles' ? 'Estas son mis ideas de título. Toca una para usarla:'
        : result.kind === 'html' ? 'Ya corregí el texto. ¿Lo aplico? (puedes deshacer con Ctrl+Z)'
        : result.kind === 'seo' ? `Descripción: ${result.seo?.description ?? '—'}\nEtiquetas: ${result.seo?.tags?.join(', ') ?? '—'}`
        : result.content || 'No recibí respuesta, intenta de nuevo.';
      setMessages([...history, { role: 'assistant', text, result }]);
    } catch (e) {
      setMessages([...history, { role: 'assistant', text: e instanceof Error ? e.message : String(e), failed: true }]);
    } finally {
      setBusy(false);
    }
  };

  const send = () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    ask(text, 'chat');
  };

  return (
    <aside className="chat" hidden={!open} aria-label="Asistente IA">
      <header className="chat-head">
        <strong>✨ Asistente IA</strong>
        <button type="button" onClick={onClose} aria-label="Cerrar chat">✕</button>
      </header>

      <div className="chat-log" aria-live="polite">
        {messages.length === 0 && (
          <p className="chat-empty">Dime qué necesitas: una idea, una introducción, reescribir un párrafo, un poema…</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role} ${m.failed ? 'failed' : ''}`}>
            <span>{m.text}</span>
            {m.result?.kind === 'text' && m.result.content && (
              <button type="button" onClick={() => onInsert(mdToHtml(m.result!.content!))}>Insertar en el artículo</button>
            )}
            {m.result?.kind === 'html' && m.result.content && (
              <button type="button" onClick={() => onApplyGrammar(m.result!.content!)}>Aplicar corrección</button>
            )}
            {m.result?.titles?.map((t) => (
              <button key={t} type="button" onClick={() => onPickTitle(t)}>{t}</button>
            ))}
            {m.result?.kind === 'seo' && m.result.seo && (
              <button type="button" onClick={() => onApplySeo(m.result!.seo!)}>Aplicar a los campos</button>
            )}
          </div>
        ))}
        {busy && <div className="bubble assistant">Escribiendo…</div>}
        <div ref={endRef} />
      </div>

      <div className="chat-quick">
        {QUICK.map((q) => (
          <button key={q.action} type="button" disabled={busy} onClick={() => ask(q.label, q.action)}>{q.label}</button>
        ))}
      </div>

      <div className="chat-input">
        <textarea
          ref={inputRef}
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Escribe tu mensaje… (Enter envía)"
        />
        <button type="button" onClick={send} disabled={busy || !input.trim()} aria-label="Enviar">➤</button>
      </div>

      <style>{`
        .chat { position: fixed; top: 4rem; right: 0; bottom: 0; width: min(380px, 100vw); z-index: 60; display: flex; flex-direction: column; background: var(--color-surface); border-left: 1px solid var(--color-line); box-shadow: -18px 0 40px -30px #000; }
        .chat[hidden] { display: none; }
        .chat-head { display: flex; justify-content: space-between; align-items: center; padding: 0.8rem 1rem; border-bottom: 1px solid var(--color-line); }
        .chat-head button { background: none; border: none; color: var(--color-muted); cursor: pointer; }
        .chat-log { flex: 1; overflow-y: auto; padding: 0.9rem; display: flex; flex-direction: column; gap: 0.6rem; }
        .chat-empty { color: var(--color-muted); font-size: 0.88rem; text-align: center; margin: auto 0; }
        .bubble { max-width: 90%; padding: 0.55rem 0.75rem; border-radius: 0.9rem; font-size: 0.88rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 0.45rem; }
        .bubble.user { align-self: flex-end; background: var(--color-brand-600); color: #fff; border-bottom-right-radius: 0.25rem; }
        .bubble.assistant { align-self: flex-start; background: var(--color-surface-2); color: var(--color-ink); border-bottom-left-radius: 0.25rem; }
        .bubble.failed { border: 1px solid #dc2626; }
        .bubble button { align-self: flex-start; text-align: left; border: 1px solid var(--color-brand-400); background: transparent; color: inherit; border-radius: 0.5rem; padding: 0.3rem 0.6rem; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
        .chat-quick { display: flex; flex-wrap: wrap; gap: 0.35rem; padding: 0 0.9rem 0.6rem; }
        .chat-quick button { border: 1px solid var(--color-line-strong); background: transparent; color: var(--color-ink); border-radius: 999px; padding: 0.25rem 0.65rem; font-size: 0.76rem; cursor: pointer; }
        .chat-input { display: flex; gap: 0.5rem; align-items: flex-end; padding: 0.7rem 0.9rem; border-top: 1px solid var(--color-line); }
        .chat-input textarea { flex: 1; resize: none; border: 1px solid var(--color-line); border-radius: 0.8rem; background: var(--color-surface-2); color: var(--color-ink); padding: 0.55rem 0.75rem; font: inherit; font-size: 0.9rem; }
        .chat-input button { width: 2.6rem; height: 2.6rem; border-radius: 50%; border: none; background: var(--color-brand-600); color: #fff; cursor: pointer; }
        .chat-input button:disabled, .chat-quick button:disabled { opacity: 0.5; cursor: default; }
      `}</style>
    </aside>
  );
}
