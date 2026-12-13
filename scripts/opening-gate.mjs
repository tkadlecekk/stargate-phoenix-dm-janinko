// The opening shot rebuilt round the reference gate (scripts/gate-final.sh): the painted ring of
// sessions/art/intro-ring.webp is replaced by the gate, turned so a chevron sits where the
// opening's locking chevron sat, lit from the same side as everywhere else, and toned into the
// picture. Writes everything the opening shot uses (intro/timeline.json, first shot):
//   intro-ring.webp            the picture with the gate (the base under the moving parts)
//   intro-ring-track.png       the symbol track, a square centred on the ring centre (it turns)
//   intro-ring-over.png        the fixed chevrons' tips that reach into the track, laid over it
//   intro-ring-chevron-bed.png what lies under the chevron (the gate without it, its bracket kept)
//   intro-ring-chevron-plate.png / -lamp.png / .png (the lock) / -lights.png
// and moves the chevron box in intro/timeline.json to the new layers' box.
//   node scripts/opening-gate.mjs        (from design/gate/intro-ring-painted.webp, the opening as painted)
import sharp from "sharp"
import fs from "node:fs"
import { execFileSync } from "node:child_process"

const ROOT = new URL("..", import.meta.url).pathname
const ART = ROOT + "sessions/art/"
const TMP = fs.mkdtempSync("/tmp/opening-gate-")
const CX = 1212.4, CY = 1067, C = -56.05 // the opening ring's centre and the locking chevron's angle
const TX = 1212, TY = 1067, TS = 1924 // the track layer: square centred here (as ring-track.mjs)
const N = 2200, U = N / 2, SC = N / 2180 // gate-final.sh renders 2200 px: SC px per unit (the opening's px)
const W = 1600, H = 900
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))

// 1. the gate renders, lit as on the screen once turned by C
const render = (name, env) => {
  const f = `${TMP}/${name}.png`
  execFileSync(ROOT + "scripts/gate-final.sh", [f], { env: { ...process.env, LROT: String(-C), ...env }, stdio: "ignore" })
  return f
}
const files = {
  full: render("full", { CHEV_ONLY: "plate,lock" }), // the chevrons dark: only the locking one lights up
  noch: render("noch", { CHEV_ONLY: "" }),
  bare: render("bare", { CHEV_ONLY: "", CHEV3_OFF: "1" }), // neither chevrons nor brackets: the track
  plate: render("plate", { CHEV_ONLY: "plate", CHEV_ISOLATE: "1" }),
  lamp: render("lamp", { CHEV_ONLY: "lamp", CHEV_ISOLATE: "1" }),
  lock: render("lock", { CHEV_ONLY: "lock", CHEV_ISOLATE: "1" }),
  lights: render("lights", { CHEV_ONLY: "lights", CHEV_ISOLATE: "1" }),
}
const G = {}
for (const [k, f] of Object.entries(files)) G[k] = await sharp(f).ensureAlpha().raw().toBuffer()
// a picture point -> the gate render (bilinear), turned so the gate's chevron at 12 lands at C
const at = (buf, x, y, cx = CX, cy = CY) => {
  const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), th = Math.atan2(dx, -dy) - (C * Math.PI) / 180
  const gx = U + r * SC * Math.sin(th) - 0.5, gy = U - r * SC * Math.cos(th) - 0.5
  if (gx < 0 || gy < 0 || gx >= N - 1 || gy >= N - 1) return [0, 0, 0, 0]
  const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, q = (y0 * N + x0) * 4
  return [0, 1, 2, 3].map((k) => buf[q + k] * (1 - fx) * (1 - fy) + buf[q + 4 + k] * fx * (1 - fy) + buf[q + N * 4 + k] * (1 - fx) * fy + buf[q + N * 4 + 4 + k] * fx * fy)
}

// 2. the tone: the painted ring's mean brightness and half of its colour cast
const keep = ROOT + "design/gate/intro-ring-painted.webp" // the opening as painted, with its own ring
const O = await sharp(keep).removeAlpha().raw().toBuffer()
const mo = [0, 0, 0], mn = [0, 0, 0]
let n = 0
for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
  const r = Math.hypot(x - CX, y - CY)
  if (r < 850 || r > 1070) continue
  const g = at(G.noch, x, y)
  if (g[3] < 250) continue
  for (let k = 0; k < 3; k++) { mo[k] += O[(y * W + x) * 3 + k]; mn[k] += g[k] }
  n++
}
const lum = (c) => 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]
const lo = lum(mo) / n, ln = lum(mn) / n
const gain = [0, 1, 2].map((k) => (0.5 * (mo[k] / n) + 0.5 * lo * (mn[k] / n / ln)) / (mn[k] / n))
const tone = (c) => c.map((v, k) => (k < 3 ? cl(v * gain[k], 0, 255) : v))
console.log(`tone: painted ring ${lo.toFixed(0)}, gate ${ln.toFixed(0)}, gain ${gain.map((g) => g.toFixed(2)).join(" ")}`)

// 3. the base picture: the gate over the painting; where the old (toothed, wider) ring reached past
// the new rim, the wall from just outside it
const base = Buffer.from(O)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const r = Math.hypot(x - CX, y - CY)
  if (r < 800 || r > 1105) continue
  const p = (y * W + x) * 3, g = tone(at(G.full, x, y)), a = g[3] / 255
  let bg = [O[p], O[p + 1], O[p + 2]]
  if (r > 1078) {
    const r2 = 1105 + (1105 - r) * 0.4, sx = Math.round(CX + ((x - CX) * r2) / r), sy = Math.round(CY + ((y - CY) * r2) / r)
    if (sx >= 0 && sy >= 0 && sx < W && sy < H) { const q = (sy * W + sx) * 3; bg = [O[q], O[q + 1], O[q + 2]] }
  }
  for (let k = 0; k < 3; k++) base[p + k] = Math.round(bg[k] * (1 - a) + g[k] * a)
}
await sharp(base, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 95 }).toFile(ART + "intro-ring.webp")

// 4. the track: the symbol band of the gate without chevrons, a square centred on (TX, TY)
const track = Buffer.alloc(TS * TS * 4)
for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
  const x = TX - TS / 2 + i + 0.5, y = TY - TS / 2 + j + 0.5, r = Math.hypot(x - TX, y - TY)
  if (r < 839 || r > 960) continue
  const g = tone(at(G.bare, x, y, TX, TY)), a = cl(Math.min(r - 840, 959 - r)) * (g[3] / 255)
  const q = (j * TS + i) * 4
  track[q] = g[0]; track[q + 1] = g[1]; track[q + 2] = g[2]; track[q + 3] = Math.round(a * 255)
}
await sharp(track, { raw: { width: TS, height: TS, channels: 4 } }).png().toFile(ART + "intro-ring-track.png")

// 4b. over the turning track: the fixed chevrons' and brackets' parts that reach into it (where the
// gate differs from the bare gate); at the locking chevron only its bracket (its own layers ride above)
const over = Buffer.alloc(W * H * 4)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const dx = x - CX, dy = y - CY, r = Math.hypot(dx, dy)
  if (r < 835 || r > 966) continue
  const th = (Math.atan2(dx, -dy) * 180) / Math.PI - C, lock = Math.abs(((th + 540) % 360) - 180) < 14
  const g = at(lock ? G.noch : G.full, x, y), b = at(G.bare, x, y)
  const d = Math.abs(g[0] - b[0]) + Math.abs(g[1] - b[1]) + Math.abs(g[2] - b[2])
  const a = cl((d - 6) / 18) * cl((966 - r) / 2)
  if (!a) continue
  const c = tone(g), q = (y * W + x) * 4
  over[q] = c[0]; over[q + 1] = c[1]; over[q + 2] = c[2]; over[q + 3] = Math.round(a * 255)
}
await sharp(over, { raw: { width: W, height: H, channels: 4 } }).png().toFile(ART + "intro-ring-over.png")

// 5. the chevron at C: its layers, and the bed (the gate without it) round them
const box = [W, H, 0, 0]
const lay = {}
for (const k of ["plate", "lamp", "lock", "lights"]) {
  const b = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - CX, dy = y - CY, r = Math.hypot(dx, dy)
    if (r < 880 || r > 1105) continue
    const th = (Math.atan2(dx, -dy) * 180) / Math.PI - C
    if (Math.abs(th) > 14) continue // only the chevron at C
    const g = at(G[k], x, y), a = g[3]
    if (a < 1) continue
    const c = k === "lamp" || k === "lights" ? g : tone(g), q = (y * W + x) * 4
    b[q] = c[0]; b[q + 1] = c[1]; b[q + 2] = c[2]; b[q + 3] = a
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y)
  }
  lay[k] = b
}
const M = 16 // the bed reaches this far round the chevron (the lock lifts out of it)
const bx = Math.max(0, box[0] - M), by = Math.max(0, box[1] - M), bw = Math.min(W, box[2] + M + 1) - bx, bh = Math.min(H, box[3] + M + 1) - by
const crop = (b) => sharp(b, { raw: { width: W, height: H, channels: 4 } }).extract({ left: bx, top: by, width: bw, height: bh }).png()
await crop(lay.plate).toFile(ART + "intro-ring-chevron-plate.png")
await crop(lay.lamp).toFile(ART + "intro-ring-chevron-lamp.png")
await crop(lay.lock).toFile(ART + "intro-ring-chevron.png")
await crop(lay.lights).toFile(ART + "intro-ring-chevron-lights.png")
const bed = Buffer.alloc(W * H * 4)
for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
  const g = tone(at(G.noch, x, y)), q = (y * W + x) * 4, p = (y * W + x) * 3
  // feathered to the edge of the box, the picture where the gate is not
  const e = cl(Math.min(x - bx, bx + bw - 1 - x, y - by, by + bh - 1 - y) / 6), a = g[3] / 255
  for (let k = 0; k < 3; k++) bed[q + k] = Math.round(base[p + k] * (1 - a) + g[k] * a)
  bed[q + 3] = Math.round(e * 255)
}
await crop(bed).toFile(ART + "intro-ring-chevron-bed.png")

// 6. the timeline's chevron box
const tlf = ROOT + "intro/timeline.json"
let tl = fs.readFileSync(tlf, "utf8")
tl = tl.replace(/("chevron": \{\s*"x": )\d+(,\s*"y": )\d+/, `$1${bx}$2${by}`)
if (!tl.includes('"over": "intro-ring-over.png"')) tl = tl.replace(/("image": "intro-ring-track.png",)/, `$1\n        "over": "intro-ring-over.png",`)
fs.writeFileSync(tlf, tl)
fs.rmSync(TMP, { recursive: true })
console.log(`opening gate written; chevron box ${bx},${by} ${bw}x${bh}`)
