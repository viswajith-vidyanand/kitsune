import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// §8 F8: web↔engine wiring — documented dev proxy (engine binds 127.0.0.1).
const ENGINE = process.env.LEARNSMITH_ENGINE_URL ?? "http://127.0.0.1:8781";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/engine": { target: ENGINE, changeOrigin: true, rewrite: (p) => p.replace(/^\/engine/, "") }
    }
  }
});