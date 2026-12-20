import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function emitVersionJson(version: string): Plugin {
  return {
    name: 'emit-version-json',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version }),
      });
    },
  };
}

export default defineConfig(({ command }) => {
  const appBuildVersion =
    command === 'build' ? process.env.APP_BUILD_VERSION || new Date().toISOString() : 'dev';

  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss(), emitVersionJson(appBuildVersion)],
    define: {
      global: 'globalThis',
      __APP_VERSION__: JSON.stringify(appBuildVersion),
    },
    // @pkmn/sim State.toRef() serializes constructor.name ('Battle','Field','Side','Pokemon',...) for Battle.fromJSON()
    esbuild: {
      keepNames: true,
    },
    worker: {
      format: 'es',
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('@pkmn/sim')) return 'vendor-pkmn-sim';
            if (id.includes('@pkmn/dex')) return 'vendor-pkmn-dex';
            if (id.includes('packages/game-engine') || id.includes('packages\\game-engine')) {
              return 'game-engine';
            }
            if (id.includes('node_modules/react') || id.includes('lucide-react')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      port: 15173,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:3001',
          changeOrigin: true,
        },
      },
    },
  };
});
