import { defineConfig } from 'vite';

// base: './' makes every asset URL relative, so the built `dist/` folder works
// from a domain root, a sub-folder (e.g. /experience/) or inside the WordPress plugin.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Stable file names so WordPress/Elementor can enqueue them without a manifest.
        entryFileNames: 'assets/fenix-experience.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: (info) => {
          const n = info.names?.[0] || info.name || '';
          if (n.endsWith('.css')) return 'assets/fenix-experience.css';
          return 'assets/[name][extname]';
        },
      },
    },
  },
});
