import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  base: mode === "pages" ? "/eft-raid-planner/" : "/",
  build: {
    outDir: mode === "pages" ? "dist-pages" : "dist",
    rollupOptions: {
      output: {
        manualChunks: {
          leaflet: ["leaflet"],
          react: ["react", "react-dom/client"],
        },
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    proxy: Object.fromEntries(
      ["json.tarkov.dev", "raw.githubusercontent.com", "assets.tarkov.dev"].map(
        (host) => [
          "/remote/" + host,
          {
            target: "https://" + host,
            changeOrigin: true,
            rewrite: (path: string) => path.slice(8 + host.length),
          },
        ],
      ),
    ),
  },
}));
