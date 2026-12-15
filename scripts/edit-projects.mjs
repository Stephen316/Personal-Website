import { createServer } from "node:http";
import { readFile, writeFile, rename } from "node:fs/promises";
import { randomBytes, createHash } from "node:crypto";

const contentFile = new URL("../src/content/projects.json", import.meta.url);
const editorFile = new URL("./project-editor.html", import.meta.url);
const token = randomBytes(24).toString("hex");
const revision = (body) => createHash("sha256").update(body).digest("hex");

// Only copy fields can change. Keep route slugs and image references intact.
function validate(next, current) {
  const string = (value) => typeof value === "string" && value.trim().length > 0;
  const url = (value) => {
    try { return ["https:", "http:"].includes(new URL(value).protocol); }
    catch { return false; }
  };
  if (!Array.isArray(next) || next.length !== current.length) return false;
  return next.every((p, i) => {
    const old = current[i];
    if (!p || p.slug !== old.slug || !string(p.name) || !string(p.summary)) return false;
    if (!Array.isArray(p.stack) || !p.stack.every(string)) return false;
    if (!Array.isArray(p.links) || !p.links.every((l) => l && string(l.label) && url(l.href))) return false;
    if (old.about ? !p.about || !string(p.about.what) || !string(p.about.built) : p.about !== undefined) return false;
    if (old.screenshots) {
      if (!Array.isArray(p.screenshots) || p.screenshots.length !== old.screenshots.length) return false;
      if (!p.screenshots.every((s, j) => {
        const previous = old.screenshots[j];
        if (!s || s.image !== previous.image || !string(s.alt)) return false;
        if (!previous.albumFade) return s.albumFade === undefined;
        return s.albumFade?.nextImage === previous.albumFade.nextImage &&
          Array.isArray(s.albumFade.covers) && s.albumFade.covers.length === 2 &&
          s.albumFade.covers.every((c, k) => c.image === previous.albumFade.covers[k].image && string(c.title));
      })) return false;
    } else if (p.screenshots !== undefined) return false;
    return true;
  });
}

// Serialize saves so two open editor windows cannot overwrite each other's changes.
let saving = false;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const port = server.address().port;
  const localHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!localHosts.includes(req.headers.host)) { res.writeHead(403).end(); return; }
  const origin = `http://${req.headers.host}`;
  try {
    if (req.method === "GET" && req.url === "/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end((await readFile(editorFile, "utf8")).replace("__TOKEN__", token));
    } else if (req.method === "GET" && req.url === "/projects") {
      const body = await readFile(contentFile, "utf8");
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ projects: JSON.parse(body), revision: revision(body) }));
    } else if (req.method === "POST" && req.url === "/projects") {
      if (req.headers.origin !== origin || req.headers["x-editor-token"] !== token) {
        res.writeHead(403).end("Open the editor using the URL printed in your terminal."); return;
      }
      if (saving) { res.writeHead(409).end("Another save is running. Please try again."); return; }
      saving = true;
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 1024 * 1024) { res.writeHead(413).end("Content is too large."); return; }
        }
        const payload = JSON.parse(body);
        const current = await readFile(contentFile, "utf8");
        if (payload.revision !== revision(current)) {
          res.writeHead(409).end("Content changed since you opened the editor. Copy your edits before reloading."); return;
        }
        if (!validate(payload.projects, JSON.parse(current))) {
          res.writeHead(400).end("Check all fields. Text must not be blank and links must use http or https."); return;
        }
        const updated = JSON.stringify(payload.projects, null, 2) + "\n";
        const temporary = new URL("./projects.json.tmp", contentFile);
        await writeFile(temporary, updated);
        await rename(temporary, contentFile);
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ revision: revision(updated) }));
      } finally { saving = false; }
    } else res.writeHead(404).end("Not found");
  } catch (error) {
    console.error(error);
    res.writeHead(500).end("Could not load or save project content. Your edits are still in this window.");
  }
});

server.listen(Number(process.env.PROJECT_EDITOR_PORT ?? 0), "127.0.0.1", () => {
  console.log(`Project editor: http://127.0.0.1:${server.address().port}`);
  console.log("Save updates src/content/projects.json. Rebuild and deploy to publish. Ctrl+C to stop.");
});
