import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const hasSupabaseEnv = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Only emit a separate supabase chunk when env vars include it in the bundle
        manualChunks(id) {
          if (hasSupabaseEnv && id.includes('node_modules/@supabase/')) return 'supabase';
          if (id.includes('node_modules/lucide-react/')) return 'icons';
        },
      },
    },
  },
});
