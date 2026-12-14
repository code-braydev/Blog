export type AiAction =
  | 'expand'
  | 'grammar'
  | 'titles'
  | 'seo'
  | 'chat';

export interface AiRequest {
  action: AiAction;
  title?: string;
  description?: string;
  bodyHtml?: string;
  tags?: string[];
  language?: string;
  messages?: { role: 'user' | 'assistant'; text: string }[];
}

export interface AiResult {
  kind: 'text' | 'html' | 'titles' | 'seo';
  content?: string;
  titles?: string[];
  seo?: { description?: string; slug?: string; tags?: string[] };
}

interface ProviderConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

function getConfig(): ProviderConfig {
  const provider = (import.meta.env.AI_PROVIDER || 'gemini').toLowerCase();
  const apiKey = import.meta.env.AI_API_KEY || '';
  const model = import.meta.env.AI_MODEL || '';

  const defaults: Record<string, { baseUrl: string; model: string }> = {
    gemini: {
      baseUrl: 'https://generativelanguage.googleapis.com',
      model: 'gemini-2.5-flash',
    },
    groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
    cerebras: { baseUrl: 'https://api.cerebras.ai/v1', model: 'llama-3.3-70b' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  };

  const fallback = defaults[provider] ?? defaults.gemini;
  return {
    provider,
    apiKey,
    model: model || fallback.model,
    baseUrl: import.meta.env.AI_BASE_URL || fallback.baseUrl,
  };
}

async function callOpenAICompatible(cfg: ProviderConfig, system: string, user: string, json: boolean): Promise<string> {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.7,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`IA (${cfg.provider} · ${res.status}): ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

async function callGemini(cfg: ProviderConfig, system: string, user: string, _json: boolean): Promise<string> {
  const res = await fetch(
    `${cfg.baseUrl}/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          { role: 'user', parts: [{ text: `${system}\n\n---\n\n${user}` }] },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 4096,
        },
      }),
    },
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`IA (gemini · ${res.status}): ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? '')
    .join('');
  if (!text) throw new Error('IA (gemini): respuesta vacía');
  return text;
}

async function complete(system: string, user: string, json = false): Promise<string> {
  const cfg = getConfig();
  if (!cfg.apiKey) {
    throw new Error('Falta AI_API_KEY en .env. Revisa .env.example');
  }
  if (cfg.provider === 'gemini') {
    return callGemini(cfg, system, user, json);
  }
  return callOpenAICompatible(cfg, system, user, json);
}

function stripCodeFence(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
}

function tryParseJson<T>(text: string): T | null {
  try {
    return JSON.parse(stripCodeFence(text)) as T;
  } catch {
    return null;
  }
}

export async function runAi(req: AiRequest): Promise<AiResult> {
  const lang = req.language || 'es';
  const title = req.title?.trim() ?? '';
  const description = req.description?.trim() ?? '';
  const body = req.bodyHtml?.trim() ?? '';

  switch (req.action) {
    case 'chat': {
      const system = `Eres el asistente de escritura del blog personal de BrayDev. Respondes en ${lang}, cercano y directo. Si te piden texto para el artículo, devuelve solo ese texto (Markdown sencillo), sin preámbulos.`;
      const article = body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 12000);
      const history = (req.messages ?? [])
        .slice(-10)
        .map((m) => `${m.role === 'user' ? 'Autor' : 'Asistente'}: ${m.text}`)
        .join('\n\n');
      const user = [
        `Artículo en el que trabaja el autor. Título: "${title || '(sin título)'}"`,
        `Contenido actual: ${article.trim() || '(vacío)'}`,
        '',
        'Conversación:',
        history,
        '',
        'Responde al último mensaje del autor.',
      ].join('\n');
      const text = await complete(system, user);
      return { kind: 'text', content: text.trim() };
    }

    case 'expand': {
      const system = `Eres el asistente de escritura del blog personal de Brayan (braydev). Escribes en ${lang}, con un tono profesional pero cálido y cercano. Tu tarea es redactar un borrador de artículo bien estructurado y útil.`;
      const user = [
        `Título del artículo: "${title || '(sin título)'}"`,
        description ? `Descripción/deck: "${description}"` : '',
        body ? `Contenido ya escrito (continúa o amplíalo sin repetir):\n${body}` : '',
        '',
        'Redacta el borrador completo en español. Reglas:',
        '- Usa párrafos separados por línea en blanco.',
        '- Encabezados con: ## Para sección, ### Para subsección.',
        '- Listas con "- " para viñetas.',
        '- Resalta palabras clave con **negrita**.',
        '- Devuelve SOLO el contenido del artículo, sin comentarios ni introducción.',
      ]
        .filter(Boolean)
        .join('\n');
      const text = await complete(system, user);
      return { kind: 'text', content: text.trim() };
    }

    case 'grammar': {
      const system = `Eres un corrector de textos en ${lang}. Corriges ortografía, gramática y coherencia SIN cambiar el estilo ni el formato.`;
      const user = [
        'Corrige el siguiente contenido. Reglas:',
        '- Devuelve SOLO el texto corregido en HTML, conservando las mismas etiquetas (<strong>, <em>, <a>, <ul>, <li>, <table>, <blockquote>, <code>, <h2>, etc.).',
        '- No agregues ni elimines estructuras; corrige el texto dentro de ellas.',
        body || '(no hay contenido)',
      ].join('\n');
      const text = await complete(system, user);
      return { kind: 'html', content: text.trim() };
    }

    case 'titles': {
      const system = `Eres experto en titulares para blogs técnicos y personales en ${lang}. Propones títulos cortos, atractivos y honestos.`;
      const user = [
        `Descripción del contenido: ${description || body.slice(0, 600) || title || '(sin contenido)'}`,
        'Propón 5 títulos alternativos, UNO por línea, sin numerarlos ni añadir explicaciones.',
      ].join('\n');
      const text = await complete(system, user);
      const titles = text
        .split('\n')
        .map((t) => t.replace(/^[•*\-–]\s*|\d+[.)]\s*/g, '').trim())
        .filter(Boolean)
        .slice(0, 5);
      return { kind: 'titles', titles };
    }

    case 'seo': {
      const system = `Eres un especialista SEO para un blog personal en ${lang} (braydev). Respondes solo con JSON válido.`;
      const user = [
        `Con el título "${title || '(vacío)'}" y este contenido:\n${body.slice(0, 3000)}`,
        '',
        'Devuelve UN objeto JSON con estas claves exactas:',
        '{"description": "metadescripción de 140-160 caracteres, persuasiva", "slug": "slug url-friendly en minúsculas y guiones", "tags": ["3-5 etiquetas cortas en español"]}',
        'No agregues nada fuera del JSON.',
      ].join('\n');
      const text = await complete(system, user, true);
      const parsed = tryParseJson<{ description?: string; slug?: string; tags?: string[] }>(text);
      if (!parsed) throw new Error('IA: no se pudo interpretar la respuesta JSON');
      return {
        kind: 'seo',
        seo: {
          description: parsed.description && parsed.description.length <= 320 ? parsed.description : undefined,
          slug: parsed.slug,
          tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 6) : undefined,
        },
      };
    }
  }
}