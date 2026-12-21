import { defineConfig } from "vite";
import type { PreviewServer, ViteDevServer } from "vite";
import solid from "vite-plugin-solid";
import { serveProgress } from "./server/local.ts";
import { profileSelection } from "./server/profile-selection.ts";
import { servePuzzles } from "./server/puzzles.ts";

function installApi(server: ViteDevServer | PreviewServer) {
  const profiles = profileSelection();
  server.middlewares.use((request, response, next) => serveProgress(profiles, request, response, next));
  server.middlewares.use(servePuzzles);
}

export default defineConfig({
  server: {
    // The profile selector updates .env.local while Vite is running.
    watch: { ignored: ["**/data/**", "**/.env.local"] },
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
