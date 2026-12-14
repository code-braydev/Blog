// Datos del autor y del sitio en un solo lugar (schema, "Sobre mí", footer).
export const SITE_NAME = 'Braydev Blog';

export const AUTHOR = {
  alias: 'BrayDev',
  name: 'Brayan Avila',
  jobTitle: 'Desarrollador Full Stack',
  city: 'Montería',
  region: 'Córdoba',
  country: 'CO',
};

export const LINKS = {
  github: 'https://github.com/code-braydev',
  linkedin: 'https://www.linkedin.com/in/braydev/',
  kofi: 'https://ko-fi.com/braydev',
  portfolio: 'https://me.braydev.xyz',
};

/** Persona (schema.org), con el mismo @id en todas las páginas. */
export function personSchema(site: URL) {
  return {
    '@type': 'Person',
    '@id': new URL('/sobre-mi#braydev', site).toString(),
    name: AUTHOR.name,
    alternateName: [AUTHOR.alias, 'Brayan'],
    url: new URL('/sobre-mi', site).toString(),
    jobTitle: AUTHOR.jobTitle,
    address: {
      '@type': 'PostalAddress',
      addressLocality: AUTHOR.city,
      addressRegion: AUTHOR.region,
      addressCountry: AUTHOR.country,
    },
    sameAs: [LINKS.github, LINKS.linkedin, LINKS.kofi, LINKS.portfolio],
  };
}

/** JSON-LD seguro para meter dentro de <script>. */
export const toJsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** "2026-12-14" → "14 de diciembre de 2026" (en UTC para que no se corra un día). */
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
