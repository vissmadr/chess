import { defineConfig } from "vite";
import type { PreviewServer, ViteDevServer } from "vite";
import solid from "vite-plugin-solid";
import { serveProgress } from "./server/local.ts";
import { servePuzzles } from "./server/puzzles.ts";

function installApi(server: ViteDevServer | PreviewServer) {
  server.middlewares.use(serveProgress);
  server.middlewares.use(servePuzzles);
}

export default defineConfig({
  server: {
    watch: { ignored: ["**/data/**"] },
    // Vite compiles the deny list before configResolved. Keep its defaults alongside local saves.
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem,key,p12,pfx,cer,der}", ".npmrc", ".yarnrc.yml", "**/.git/**", "**/data/**"],
    },
  },
  plugins: [solid(), {
    name: "chess-api",
    configureServer: installApi,
    configurePreviewServer: installApi,
  }],
});
