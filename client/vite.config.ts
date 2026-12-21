import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Reads PORT from the backend's .env (one folder up) so the dev proxy hits the right server.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', '');
  const target = `http://localhost:${env.PORT || 3000}`;
  return {
    plugins: [react()],
    server: {
      proxy: { '/seats': target, '/holds': target },
    },
  };
});
