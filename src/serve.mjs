#!/usr/bin/env node
// Local preview: builds the site and serves dist/ under /stargate-phoenix-dm-janinko/,
// the same path GitHub Pages uses. Rebuilds when sessions/, src/ or design/ change —
// just reload the page.
//
//   npm run preview         exactly what GitHub Pages will publish (drafts hidden)
//   npm run dev             same, plus sessions marked `draft: true`
//   ... -- --port 3000      another port (default 8080)
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const DIST = path.join(ROOT, "dist")
const BASE = "/stargate-phoenix-dm-janinko/"
const drafts = process.argv.includes("--drafts")
const portArg = process.argv.indexOf("--port")
const PORT = portArg > 0 ? Number(process.argv[portArg + 1]) : 8080

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
}

// a fresh process each time, so edits to src/build.mjs itself take effect too
function rebuild() {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, "src", "build.mjs"), ...(drafts ? ["--drafts"] : [])], { encoding: "utf8" })
    console.log(`${out.trim()} — ${new Date().toLocaleTimeString("cs-CZ")}`)
  } catch (e) {
    console.error("✖ build failed:\n" + (e.stderr || e.message))
  }
}
rebuild()

let timer
for (const dir of ["sessions", "src", "design"]) {
  const p = path.join(ROOT, dir)
  if (fs.existsSync(p))
    fs.watch(p, { recursive: true }, () => {
      clearTimeout(timer)
      timer = setTimeout(rebuild, 150)
    })
}

http
  .createServer((req, res) => {
    const url = decodeURIComponent((req.url || "/").split("?")[0])
    if (url === "/" || url === BASE.slice(0, -1)) {
      res.writeHead(302, { Location: BASE })
      return res.end()
    }
    const send404 = () => {
      res.writeHead(404, { "Content-Type": TYPES[".html"] })
      fs.createReadStream(path.join(DIST, "404.html")).pipe(res)
    }
    if (!url.startsWith(BASE)) return send404()
    let file = path.join(DIST, url.slice(BASE.length))
    if (!file.startsWith(DIST)) return send404()
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.endsWith("/")) {
        res.writeHead(301, { Location: url + "/" })
        return res.end()
      }
      file = path.join(file, "index.html")
    }
    if (!fs.existsSync(file)) return send404()
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" })
    fs.createReadStream(file).pipe(res)
  })
  .listen(PORT, () => {
    console.log(`\n  Stargate Phoenix → http://localhost:${PORT}${BASE}${drafts ? "   (drafts shown)" : ""}\n  Ctrl+C to stop\n`)
  })
