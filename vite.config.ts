import { defineConfig } from "vite";
export default defineConfig({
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
});
