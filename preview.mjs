// Local preview: `node preview.mjs`, then open http://localhost:8081/notes/
// Rebuilds a few seconds after you save; refresh the page to see it.
import { createServer } from "node:http"
import { readFile, readdir, stat } from "node:fs/promises"
import { spawn } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(root, "public")
const watched = ["content", "quartz/styles", "quartz/components", "quartz/static", "quartz.ts", "quartz.config.yaml"]
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".xml": "application/xml", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".ico": "image/x-icon", ".ttf": "font/ttf", ".woff2": "font/woff2",
}

// newest change time and file count, so edits, new files and deletions all register
async function snapshot(p) {
  const s = await stat(p).catch(() => null)
  if (!s) return [0, 0]
  if (!s.isDirectory()) return [s.mtimeMs, 1]
  let newest = 0, count = 0
  for (const name of await readdir(p)) {
    if (name === ".obsidian" || name === ".DS_Store") continue
    const [t, n] = await snapshot(path.join(p, name))
    newest = Math.max(newest, t)
    count += n
  }
  return [newest, count]
}
const state = async () =>
  JSON.stringify(await Promise.all(watched.map((w) => snapshot(path.join(root, w)))))

const build = () =>
  new Promise((done) => {
    const started = Date.now()
    spawn("npx", ["quartz", "build"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] }).on(
      "exit",
      (code) => {
        console.log(code ? "build failed" : `rebuilt in ${((Date.now() - started) / 1000).toFixed(1)}s`)
        done()
      },
    )
  })

createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(req.url.split("?")[0])
    if (url === "/" || url === "/notes") return res.writeHead(302, { location: "/notes/" }).end()
    let file = path.join(out, path.normalize(url.replace(/^\/notes\//, "/")))
    if (url.endsWith("/")) file = path.join(file, "index.html")
    let status = 200, body
    for (const candidate of [file, file + ".html"]) {
      body = await readFile(candidate).catch(() => null)
      if (body) { file = candidate; break }
    }
    if (!body) {
      if ((await stat(file).catch(() => null))?.isDirectory())
        return res.writeHead(302, { location: req.url + "/" }).end()
      status = 404
      file = path.join(out, "404.html")
      body = await readFile(file).catch(() => "not found")
    }
    res.writeHead(status, {
      "content-type": types[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-store",
    })
    res.end(body)
  } catch {
    res.writeHead(500).end()
  }
}).listen(8081, "127.0.0.1", () => console.log("preview at http://localhost:8081/notes/"))

let last = ""
for (;;) {
  const now = await state()
  if (now !== last) {
    last = now
    await build()
  }
  await new Promise((r) => setTimeout(r, 1000))
}
