/**
 * Build de l'interface (web/ → dist/), servie ensuite par Hono comme fichiers statiques.
 * En développement (`bun run dev:web`), Vite relaie /api et /auth vers le serveur Bun lancé à côté.
 */
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  root: "web",
  plugins: [svelte()],
  build: { outDir: "../dist", emptyOutDir: true },
  server: {
    proxy: { "/api": "http://localhost:3000", "/auth": "http://localhost:3000" },
  },
});
