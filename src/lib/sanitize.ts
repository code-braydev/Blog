import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'span',
  'a', 'img', 'figure', 'figcaption',
  'ul', 'ol', 'li',
  'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'iframe', 'div', 'input',
];

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      span: ['style'],
      th: ['colspan', 'rowspan', 'style'],
      td: ['colspan', 'rowspan', 'style'],
      table: ['style'],
      iframe: ['src', 'width', 'height', 'allowfullscreen', 'frameborder', 'allow', 'title'],
      div: ['data-type', 'class'],
      ul: ['data-type', 'class'],
      li: ['data-type', 'class'],
      input: ['type', 'checked', 'disabled'],
    },
    allowedStyles: {
      span: {
        color: [/^#(0x)?[0-9a-f]+$/i, /^rgb\((\s*\d+\s*,){2}\s*\d+\s*\)$/],
        'background-color': [/^#(0x)?[0-9a-f]+$/i, /^rgb\((\s*\d+\s*,){2}\s*\d+\s*\)$/],
      },
      td: { 'text-align': [/^left$/, /^right$/, /^center$/], 'background-color': [/^#(0x)?[0-9a-f]+$/i] },
      th: { 'text-align': [/^left$/, /^right$/, /^center$/], 'background-color': [/^#(0x)?[0-9a-f]+$/i] },
    },
    allowedSchemes: ['http', 'https', 'mailto', 'data'],
    allowedSchemesByTag: {
      img: ['http', 'https', 'data'],
      iframe: ['http', 'https'],
    },
    transformTags: {
      iframe: (tagName, attribs) => {
        const src = attribs.src || '';
        const isYouTube =
          /youtube\.com\/embed\//.test(src) ||
          /youtube-nocookie\.com\/embed\//.test(src);
        if (!isYouTube) {
          return { tagName: 'p', attribs: {}, text: `[${src}]` } as sanitizeHtml.Tag;
        }
        return {
          tagName,
          attribs: {
            src,
            title: attribs.title || 'Video de YouTube',
            allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
            allowfullscreen: 'true',
            frameborder: '0',
            class: 'yt-embed',
          },
        } as sanitizeHtml.Tag;
      },
    },
  });
}
