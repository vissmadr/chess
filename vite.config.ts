import { defineConfig } from "vite";
import type { PreviewServer, ViteDevServer } from "vite";
import solid from "vite-plugin-solid";
import { servePuzzles } from "./server/puzzles.ts";

function installApi(server: ViteDevServer | PreviewServer) {
  server.middlewares.use(servePuzzles);
}

export default defineConfig({
  plugins: [solid(), {
    name: "puzzles",
    configureServer: installApi,
    configurePreviewServer: installApi,
    configResolved(config) {
      config.server.fs.deny.push("**/data/**");
    },
  }],
});
