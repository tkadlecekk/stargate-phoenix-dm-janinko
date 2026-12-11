#!/usr/bin/env node
// Static site generator for the Stargate Phoenix session archive.
//
//   sessions/session-NNN.md       one session log (frontmatter + Markdown)
//   sessions/art/session-NNN-K.webp its pictures (made by `npm run art`); the log's `art:` list
//                                 gives their captions. Picture 1 is the cover, the rest a gallery.
//
// Output: dist/ — every link is relative, so the site works under any base path
// (GitHub Pages serves it at /stargate-phoenix-dm-janinko/).
//
//   node src/build.mjs            production build (drafts left out) — what GitHub Pages gets
//   node src/build.mjs --drafts   also renders sessions marked `draft: true`
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import matter from "gray-matter"
import { Marked } from "marked"
import sharp from "sharp"
import { createHash } from "node:crypto"

// content hash of each asset, appended to its URL: GitHub Pages caches files for 10 minutes, so
// without it a browser can pair a new page with a stale stylesheet right after a deploy
const ASSET_V = Object.fromEntries(
  ["style.css", "carousel.js"].map((f) => [f, createHash("sha256").update(fs.readFileSync(new URL(f, import.meta.url))).digest("hex").slice(0, 10)]),
)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
// campaign logo (phoenix in front of the gate) shown in the page headers
const LOGO = path.join(ROOT, "intro", "logo.png")
const LOGO_V = createHash("sha256").update(fs.readFileSync(LOGO)).digest("hex").slice(0, 10)
const logo = (root, h, cls) => {
  const w = Math.round((h * 745) / 400)
  return `<img class="${cls}" src="${root}assets/logo.webp?v=${LOGO_V}" alt="" width="${w}" height="${h}" decoding="async">`
}
const SESSIONS = path.join(ROOT, "sessions")
const ART = path.join(SESSIONS, "art")
const DIST = path.join(ROOT, "dist")
// Each build writes to its own temporary folder and swaps it in at the end, so two builds
// running at once (dev server + a manual `npm run build`) never delete each other's files.
const OUT = path.join(ROOT, `.dist-tmp-${process.pid}`)
const SITE = {
  title: "Stargate Phoenix",
  kicker: "Phoenix Command · Mission log archive",
  description: "Záznamy z herních sezení kampaně Stargate Phoenix.",
  url: "https://tkadlecekk.github.io/stargate-phoenix-dm-janinko/",
}

const md = new Marked({ gfm: true })

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const fmtDate = (d) => {
  if (!d) return ""
  const date = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(date.getTime())) return esc(String(d))
  return new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date)
}
const isoDate = (d) => {
  const date = d instanceof Date ? d : new Date(d)
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10)
}
const logNo = (n) => String(n ?? "?").padStart(3, "0")

// ── Gate ring: original SVG motif (outer ring, 9 chevrons, tick ring, event horizon) ──
let gateSeq = 0
function gate({ size = 320, cls = "gate", horizon = true } = {}) {
  const c = 100
  const gid = `eh${++gateSeq}`
  const chev = Array.from({ length: 9 }, (_, i) => {
    const a = -90 + i * 40
    return `<g transform="rotate(${a + 90} ${c} ${c})"><path class="chev" d="M${c - 7} 6 L${c + 7} 6 L${c} 17 Z"/></g>`
  }).join("")
  const ticks = Array.from({ length: 39 }, (_, i) => {
    const a = (i * 360) / 39
    return `<line class="tick" x1="${c}" y1="22" x2="${c}" y2="${i % 3 === 0 ? 31 : 28}" transform="rotate(${a} ${c} ${c})"/>`
  }).join("")
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 200 200" aria-hidden="true">
  <defs><radialGradient id="${gid}" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#bff7fb" stop-opacity=".55"/><stop offset="45%" stop-color="#3fc6d8" stop-opacity=".35"/>
    <stop offset="100%" stop-color="#0a3a52" stop-opacity=".05"/></radialGradient></defs>
  <circle class="ring-outer" cx="${c}" cy="${c}" r="88"/>
  <g class="ticks">${ticks}</g>
  <circle class="ring-inner" cx="${c}" cy="${c}" r="66"/>
  ${horizon ? `<circle class="horizon" cx="${c}" cy="${c}" r="63" fill="url(#${gid})"/>` : ""}
  ${chev}
</svg>`
}

// ── Layout ──────────────────────────────────────────────────────────────────
function page({ root, title, description, body, ogImage, bodyClass = "" }) {
  const fullTitle = title ? `${title} · ${SITE.title}` : `${SITE.title} — Phoenix Command`
  return `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || SITE.description)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description || SITE.description)}">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">\n<meta name="twitter:card" content="summary_large_image">` : ""}
<meta name="theme-color" content="#04070d">
<link rel="icon" href="${root}assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:ital,wght@0,400;0,600;1,400&family=Oxanium:wght@500;600;700&display=swap">
<link rel="stylesheet" href="${root}assets/style.css?v=${ASSET_V["style.css"]}">
</head>
<body class="${bodyClass}">
<div class="stars" aria-hidden="true"></div>
${body}
<footer class="site-footer">
  <span>Phoenix Command // neoficiální deník kampaně</span>
  <span>Stargate je ochranná známka svých vlastníků; tento web s nimi nesouvisí.</span>
</footer>
</body>
</html>
`
}

function artTag(s, root, cls, loading = "lazy") {
  if (!s.art) return `<div class="${cls} art-missing">${gate({ size: 180, cls: "gate gate-placeholder" })}<span>Session art zatím chybí</span></div>`
  return `<img class="${cls}" src="${root}art/${s.art}" alt="Session art: ${esc(s.title)}" loading="${loading}" decoding="async" width="1600" height="900">`
}

const HAS_INTRO = () => fs.existsSync(path.join(ART, "intro.mp4")) && fs.existsSync(path.join(ART, "intro.jpg"))

function indexPage(sessions) {
  const root = "./"
  const latest = sessions[0]
  const list = sessions.length
    ? sessions
        .map(
          (s, i) => `
  <a class="log-card" href="sessions/${s.slug}/">
    <div class="log-card-media">${artTag(s, root, "log-card-art", i < 2 ? "eager" : "lazy")}</div>
    <div class="log-card-text">
      <div class="log-meta"><span class="log-no">LOG ${logNo(s.session)}</span>${s.draft ? '<span class="badge-draft">Návrh</span>' : ""}<time datetime="${isoDate(s.date)}">${fmtDate(s.date)}</time></div>
      <h2>${esc(s.title)}</h2>
      ${s.summary ? `<p>${esc(s.summary)}</p>` : ""}
      <span class="read">Otevřít záznam <span aria-hidden="true">→</span></span>
    </div>
  </a>`,
        )
        .join("\n")
    : `
  <div class="empty">
    ${gate({ size: 160, cls: "gate gate-empty", horizon: false })}
    <p>Zatím žádný přenos.</p>
    <p class="muted">Brána čeká na první záznam ze sezení.</p>
  </div>`

  const body = `
<header class="hero">
  <div class="hero-gate">${logo(root, 183, "hero-logo")}</div>
  <div class="hero-text">
    <p class="kicker">${esc(SITE.kicker)}</p>
    <h1>${esc(SITE.title)}</h1>
    <p class="lede">${esc(SITE.description)}</p>
    <p class="status"><span class="dot"></span>${sessions.length} ${sessions.length === 1 ? "záznam" : sessions.length >= 2 && sessions.length <= 4 ? "záznamy" : "záznamů"}${latest ? ` · poslední ${fmtDate(latest.date)}` : ""}</p>
  </div>
</header>
${
  HAS_INTRO()
    ? `<section class="intro" aria-label="Úvodní znělka">
  <video class="intro-video" src="${root}art/intro.mp4" poster="${root}art/intro.jpg" controls playsinline preload="metadata" width="1280" height="720"></video>
</section>`
    : ""
}
<main class="logs">
${list}
</main>`
  return page({ root, body, ogImage: latest?.art ? `${SITE.url}art/${latest.art}` : null, bodyClass: "home" })
}

function sessionPage(s, prev, next) {
  const root = "../../"
  const nav = (x, dir) =>
    x
      ? `<a class="pager-${dir}" href="../${x.slug}/"><span class="pager-label">${dir === "prev" ? "← Předchozí" : "Další →"}</span><span class="pager-title">LOG ${logNo(x.session)} · ${esc(x.title)}</span></a>`
      : `<span class="pager-${dir} pager-empty"></span>`
  const body = `
<nav class="topbar"><a href="${root}" class="brand">${logo(root, 28, "brand-logo")}<span>${esc(SITE.title)}</span></a><a href="${root}" class="back">Všechny záznamy</a></nav>
<div class="session-body">
<header class="session-hero">
  <div class="session-head">
    <div class="log-meta"><span class="log-no">LOG ${logNo(s.session)}</span>${s.draft ? '<span class="badge-draft">Návrh, nebude publikováno</span>' : ""}<time datetime="${isoDate(s.date)}">${fmtDate(s.date)}</time>${s.ingame ? `<span class="ingame">${esc(s.ingame)}</span>` : ""}</div>
    <h1>${esc(s.title)}</h1>
    ${s.summary ? `<p class="lede">${esc(s.summary)}</p>` : ""}
  </div>
</header>
${
  s.images.length
    ? `<aside class="carousel" aria-labelledby="art-h" data-carousel>
<h2 id="art-h" class="carousel-title">Session art <span class="carousel-count" aria-live="polite"><span data-pos>1</span> / ${s.images.length}</span></h2>
<div class="carousel-view">
<button class="carousel-arrow prev" type="button" aria-label="Předchozí obrázek" data-prev><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
<figure class="carousel-stage">
  <a class="carousel-main" href="${root}art/${s.images[0].file}" data-main-link><img src="${root}art/${s.images[0].file}" alt="${esc(s.images[0].caption)}" width="1600" height="900" decoding="async" data-main-img></a>
  <figcaption data-caption>${esc(s.images[0].caption)}</figcaption>
</figure>
<button class="carousel-arrow next" type="button" aria-label="Další obrázek" data-next><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
</div>
<ol class="carousel-thumbs" data-thumbs>
${s.images
  .map(
    (im, i) =>
      `  <li><a href="${root}art/${im.file}" data-index="${i}" data-full="${root}art/${im.file}" data-caption="${esc(im.caption)}"${i === 0 ? ' aria-current="true"' : ""} aria-label="Obrázek ${i + 1}: ${esc(im.caption)}"><img src="${root}art/thumb/${im.file}" alt="" width="320" height="180" loading="lazy" decoding="async"></a></li>`,
  )
  .join("\n")}
</ol>
<script src="${root}assets/carousel.js?v=${ASSET_V["carousel.js"]}" defer></script>
</aside>`
    : ""
}
${
  s.cutscene.length
    ? `<section class="cutscene" aria-labelledby="cut-h">
<h2 id="cut-h" class="cutscene-title">Úvodní znělka</h2>
<ol class="cutscene-shots">
${s.cutscene
  .map(
    (c) =>
      `  <li><h3>${esc(c.name)}</h3><p>${md.parseInline(String(c.shot))}</p></li>`,
  )
  .join("\n")}
</ol>
</section>`
    : ""
}
<main class="prose">
${s.html}
</main>
</div>
<nav class="pager">${nav(prev, "prev")}${nav(next, "next")}</nav>`
  return page({
    root,
    title: `LOG ${logNo(s.session)}: ${s.title}`,
    description: s.summary,
    body,
    ogImage: s.art ? `${SITE.url}art/${s.art}` : null,
    bodyClass: "session",
  })
}

// ── Build ───────────────────────────────────────────────────────────────────
export async function build({ drafts = false } = {}) {
  const files = fs.existsSync(SESSIONS) ? fs.readdirSync(SESSIONS).filter((f) => /^session-\d+\.md$/.test(f)) : []
  const sessions = files
    .map((f) => {
      const slug = f.replace(/\.md$/, "")
      const { data, content } = matter(fs.readFileSync(path.join(SESSIONS, f), "utf8"))
      const planned = Array.isArray(data.art) ? data.art : []
      const images = planned
        .map((a, i) => ({ file: `${slug}-${i + 1}.webp`, caption: a?.caption ?? "" }))
        .filter((im) => fs.existsSync(path.join(ART, im.file)))
      return {
        slug,
        title: data.title || slug,
        session: data.session,
        date: data.date,
        ingame: data.ingame,
        summary: data.summary,
        draft: data.draft === true,
        art: images[0]?.file ?? null,
        gallery: images.slice(1),
        images,
        cutscene: Array.isArray(data.cutscene) ? data.cutscene.filter((c) => c?.name && c?.shot) : [],
        html: md.parse(content),
      }
    })
    .filter((s) => drafts || !s.draft)
    .sort((a, b) => (Number(b.session) || 0) - (Number(a.session) || 0))

  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(path.join(OUT, "assets"), { recursive: true })
  fs.copyFileSync(path.join(ROOT, "src", "style.css"), path.join(OUT, "assets", "style.css"))
  fs.copyFileSync(path.join(ROOT, "src", "carousel.js"), path.join(OUT, "assets", "carousel.js"))
  fs.writeFileSync(path.join(OUT, "assets", "icon.svg"), fs.readFileSync(path.join(ROOT, "design", "icon.svg")))
  await sharp(LOGO).resize({ width: 680 }).webp({ quality: 88, alphaQuality: 100 }).toFile(path.join(OUT, "assets", "logo.webp"))
  fs.writeFileSync(path.join(OUT, ".nojekyll"), "")

  fs.writeFileSync(path.join(OUT, "index.html"), indexPage(sessions))
  if (HAS_INTRO()) {
    fs.mkdirSync(path.join(OUT, "art"), { recursive: true })
    for (const f of ["intro.mp4", "intro.jpg"]) fs.copyFileSync(path.join(ART, f), path.join(OUT, "art", f))
  }
  // chronological order for prev/next: older = previous
  for (const [i, s] of sessions.entries()) {
    const dir = path.join(OUT, "sessions", s.slug)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, "index.html"), sessionPage(s, sessions[i + 1], sessions[i - 1]))
    fs.mkdirSync(path.join(OUT, "art", "thumb"), { recursive: true })
    for (const im of s.images) {
      fs.copyFileSync(path.join(ART, im.file), path.join(OUT, "art", im.file))
      // small copy for the carousel's thumbnail strip
      await sharp(path.join(ART, im.file)).resize({ width: 320 }).webp({ quality: 72 }).toFile(path.join(OUT, "art", "thumb", im.file))
    }
  }
  fs.writeFileSync(
    path.join(OUT, "404.html"),
    page({
      root: "/stargate-phoenix-dm-janinko/",
      title: "Adresa neexistuje",
      body: `<main class="empty">${gate({ size: 160, cls: "gate gate-empty", horizon: false })}<p>Chevron 7 se nezamkl.</p><p class="muted">Tahle adresa nikam nevede. <a href="/stargate-phoenix-dm-janinko/">Zpět do archivu</a></p></main>`,
    }),
  )
  const old = `${DIST}-old-${process.pid}`
  for (let attempt = 0; ; attempt++) {
    try {
      if (fs.existsSync(DIST)) fs.renameSync(DIST, old)
      fs.renameSync(OUT, DIST)
      break
    } catch (e) {
      // another build swapped at the same instant: try again, give up after a few tries
      if (attempt >= 5) throw e
    }
  }
  fs.rmSync(old, { recursive: true, force: true })
  return sessions
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = await build({ drafts: process.argv.includes("--drafts") })
  console.log(`✔ dist/ — ${list.length} session(s)${list.some((s) => s.draft) ? " (incl. drafts)" : ""}`)
}
