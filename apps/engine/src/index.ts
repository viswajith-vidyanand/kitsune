/**
 * LearnSmith engine — Step 0 stub.
 *
 * Binds 127.0.0.1 only (blueprint D13: UI↔engine over localhost with an
 * ephemeral token; the token lands in Step 5 with the sidecar API).
 * Real routes arrive in Steps 3–7 (storage → outline → scenes → jobs).
 */
import { createServer } from "node:http";

const PORT = Number(process.env.LEARNSMITH_ENGINE_PORT ?? 8781);

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ success: true, status: "ok", version: "0.1.0", step: 0 }));
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ success: false, error: "not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[engine] Step 0 stub listening on http://127.0.0.1:${PORT}`);
});