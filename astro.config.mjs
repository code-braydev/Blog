// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Vista previa de artículos: la ruta solo existe en desarrollo
/** @type {import('astro').AstroIntegration} */
const localPreview = {
    name: 'vista-previa-local',
    hooks: {
        'astro:config:setup': ({ command, injectRoute }) => {
            if (command !== 'dev') return;
            injectRoute({
                pattern: '/admin/vista/[slug]',
                entrypoint: './src/preview/vista.astro',
                prerender: false,
            });
        },
    },
};

// https://astro.build/config
export default defineConfig({
    // Único lugar donde está el dominio (para moverlo a un subdominio, cambia solo esto)
    site: 'https://braydev.xyz',
    integrations: [react(), localPreview],
    // La portada ya lista todo: /articulos queda como atajo
    redirects: { '/articulos': '/' },
    vite: {
        // Exponer a import.meta.env (solo se usa en código servidor/middleware)
        envPrefix: ['PUBLIC_', 'AI_', 'GIT_', 'VERCEL_'],
        // Forzar el pre-bundle de react-dom/client como ESM (evita "does not
        // provide an export named 'createRoot'" al hidratar islas React)
        optimizeDeps: {
            include: ['react', 'react-dom', 'react-dom/client'],
        },
    },
});
