import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    'import.meta.env.VITE_ARIANET_BAAS_URL': JSON.stringify(
      process.env.ARIANET_BAAS_URL || process.env.VITE_ARIANET_BAAS_URL || ''
    ),
    'import.meta.env.VITE_ARIANET_BAAS_ANON_KEY': JSON.stringify(
      process.env.ARIANET_BAAS_ANON_KEY || process.env.VITE_ARIANET_BAAS_ANON_KEY || ''
    ),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
