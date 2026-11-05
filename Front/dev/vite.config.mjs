import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";

const frontRoot = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [vue()],
  cacheDir: `${frontRoot}/node_modules/.vite-cost-lite`,
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: { allow: [frontRoot] },
    proxy: {
      "/cost": {
        target: process.env.COST_LITE_BACKEND || "http://127.0.0.1:18080",
        changeOrigin: true,
      },
    },
  },
  build: { outDir: `${frontRoot}/dist`, emptyOutDir: true },
});
