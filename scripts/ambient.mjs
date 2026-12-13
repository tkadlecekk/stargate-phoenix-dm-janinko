// Living surroundings: clouds drift, mist curls, waterfalls fall, water ripples - small motions in
// the still pictures, rendered as a PNG sequence that the renderer lays over a shot's surroundings
// (the parallax plate, under the subject, before the camera move).
//
// A shot carries in intro/timeline.json
//   ambient = [ { kind, poly, key?, dir?, speed? }, ... ]
//     kind   "clouds" | "mist" | "fall" (flowing: the picture is advected along a gently swirling
//            flow, two phases cross-faded so it never stretches - the classic flow-map loop)
//            "water" (reflections wobble sideways with the ripples and the bright ones glint)
//     poly   [[x, y], ...] the region, in the 1600 x 900 picture; edges are feathered and the
//            motion fades out towards them, so nothing is dragged in from outside
//            "rays" (light streaming outwards from `center` [x, y], pulses running along it)
//     key    "bright": only the light parts inside the region (a waterfall's streams)
//            "notfire": not the fire-coloured parts (a phoenix in front of the light)
//     dir    [dx, dy] the flow's direction (clouds, mist, fall); speed px/s of the picture
// Frames are cached in .work/cache/ambient/ (keyed by the plate, the regions and the frame count).
import sharp from "sharp"
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"

const W = 1600, H = 900
const DEF = {
  clouds: { speed: 9, period: 3.2, swirl: 0.6, scale: 160 },
  mist: { speed: 12, period: 2.6, swirl: 1.2, scale: 90 },
  fall: { speed: 70, period: 0.7, swirl: 0.15, scale: 40 },
  water: { amp: 2.2, glint: 0.28 },
  rays: { speed: 22, period: 2.4, swirl: 0.05, scale: 120, pulse: 0.22 },
}
const cl = (v) => Math.max(0, Math.min(1, v))

// smooth value noise in [0, 1]
function noise2(seed) {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295 }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1)
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
  }
}

async function regionMask(poly, key, plate, circles = [], exclude = []) {
  const pts = poly.map(([x, y]) => `${x},${y}`).join(" ")
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><polygon points="${pts}" fill="#fff"/></svg>`
  let m = await sharp(Buffer.from(svg)).extractChannel(0).raw().toBuffer()
  const keys = Array.isArray(key) ? key : [key]
  // exclude: polygons that stay exactly still (e.g. a galaxy seen through the vapour), soft-edged
  if (exclude.length) {
    const ex = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${exclude.map((q) => `<polygon points="${q.map(([x, y]) => `${x},${y}`).join(" ")}" fill="#fff"/>`).join("")}</svg>`
    const e = await sharp(Buffer.from(ex)).extractChannel(0).blur(10).raw().toBuffer()
    m = Buffer.from(m)
    for (let i = 0; i < W * H; i++) m[i] = Math.round(m[i] * (1 - e[i] / 255))
  }
  // notstars: the stars (points brighter than what is round them) stay where they are
  if (keys.includes("notstars")) {
    const L = Buffer.alloc(W * H)
    for (let i = 0; i < W * H; i++) L[i] = (plate[i * 3] + plate[i * 3 + 1] + plate[i * 3 + 2]) / 3
    const Lb = await sharp(L, { raw: { width: W, height: H, channels: 1 } }).blur(4).extractChannel(0).raw().toBuffer()
    const st = Buffer.alloc(W * H)
    for (let i = 0; i < W * H; i++) st[i] = L[i] - Lb[i] > 22 ? 255 : 0
    const sd = await sharp(st, { raw: { width: W, height: H, channels: 1 } }).dilate(2).blur(1.5).extractChannel(0).raw().toBuffer()
    m = Buffer.from(m)
    for (let i = 0; i < W * H; i++) m[i] = Math.round(m[i] * (1 - sd[i] / 255))
  }
  if (keys.includes("bright")) {
    m = Buffer.from(m)
    for (let i = 0; i < W * H; i++) { const l = (plate[i * 3] + plate[i * 3 + 1] + plate[i * 3 + 2]) / 3; m[i] = Math.round(m[i] * cl((l - 120) / 50)) }
  }
  if (keys.includes("notfire")) {
    const f = Buffer.alloc(W * H)
    for (let i = 0; i < W * H; i++) {
      const R = plate[i * 3], G = plate[i * 3 + 1], B = plate[i * 3 + 2]
      f[i] = Math.round(255 * Math.max(cl(((R - B) / (R + 1) - 0.45) / 0.2) * cl((R - 60) / 60), cl((R - B + 10) / 20) * cl((R - 170) / 40)))
    }
    // grown a little, so the fire's glowing edge stays put too
    const fb = await sharp(f, { raw: { width: W, height: H, channels: 1 } }).blur(5).extractChannel(0).raw().toBuffer()
    m = Buffer.from(m)
    for (let i = 0; i < W * H; i++) m[i] = Math.round(m[i] * (1 - cl(fb[i] / 255 * 3)))
  }
  if (circles.length) {
    // never the gate: its ring and horizon stay exactly as they are
    m = Buffer.from(m)
    for (const [cx, cy, r] of circles)
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, Math.ceil(cx + r)); x++)
          if (Math.hypot(x - cx, y - cy) < r) m[y * W + x] = 0
  }
  const soft = await sharp(m, { raw: { width: W, height: H, channels: 1 } }).blur(3).extractChannel(0).raw().toBuffer()
  // "hold": how freely a pixel may move - zero at the region's edge, full ~25 px inside it
  const hold = await sharp(m, { raw: { width: W, height: H, channels: 1 } }).blur(14).extractChannel(0).raw().toBuffer()
  return { soft, hold }
}

// fill the pixels that are not `known` from the known ones round them (push-pull): the sky continued
// behind a gate or a person, so moving clouds never drag those in
function fillFrom(plate, known) {
  const levels = []
  let w = W, h = H
  let sum = new Float32Array(w * h * 3), wt = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) { const k = known[i]; wt[i] = k; for (let c = 0; c < 3; c++) sum[i * 3 + c] = plate[i * 3 + c] * k }
  levels.push({ w, h, sum, wt })
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), ns = new Float32Array(nw * nh * 3), nwt = new Float32Array(nw * nh)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = Math.min(nh - 1, y >> 1) * nw + Math.min(nw - 1, x >> 1), i = y * w + x
      nwt[j] += wt[i]; for (let c = 0; c < 3; c++) ns[j * 3 + c] += sum[i * 3 + c]
    }
    w = nw; h = nh; sum = ns; wt = nwt; levels.push({ w, h, sum, wt })
  }
  // from the coarsest level down: a pixel without enough known weight takes the coarser colour
  let col = new Float32Array(3)
  { const L = levels[levels.length - 1]; for (let c = 0; c < 3; c++) col[c] = L.wt[0] ? L.sum[c] / L.wt[0] : 128 }
  let prev = { w: 1, h: 1, col }
  for (let li = levels.length - 2; li >= 0; li--) {
    const L = levels[li], c2 = new Float32Array(L.w * L.h * 3)
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x, j = Math.min(prev.h - 1, y >> 1) * prev.w + Math.min(prev.w - 1, x >> 1)
      const a = Math.min(1, L.wt[i])
      for (let c = 0; c < 3; c++) { const own = L.wt[i] ? L.sum[i * 3 + c] / L.wt[i] : 0; c2[i * 3 + c] = own * a + prev.col[j * 3 + c] * (1 - a) }
    }
    prev = { w: L.w, h: L.h, col: c2 }
  }
  const out = Buffer.alloc(W * H * 3)
  for (let i = 0; i < W * H * 3; i++) out[i] = Math.round(prev.col[i])
  return out
}

export async function ambientFrames(platePath, regions, frames, fps, cacheRoot, opts = {}) {
  const circles = opts.circles ?? []
  const st = fs.statSync(platePath)
  const key = crypto.createHash("sha1").update(JSON.stringify([platePath, st.size, st.mtimeMs, regions, frames, fps, circles, opts.subject ?? null, 5])).digest("hex").slice(0, 16)
  const dir = path.join(cacheRoot, key)
  const plate = await sharp(platePath).resize(W, H).removeAlpha().raw().toBuffer()
  const masks = []
  for (const r of regions) masks.push(await regionMask(r.poly, r.key, plate, circles, r.exclude ?? []))
  // sharp cloud styles sample a sky continued behind the gate and the subject
  const subj = opts.subject ? await sharp(opts.subject).resize(W, H).extractChannel(0).raw().toBuffer() : null
  const skies = regions.map((r, ri) => {
    if (r.kind !== "clouds" || !r.style) return null
    const known = new Float32Array(W * H)
    for (let i = 0; i < W * H; i++) known[i] = (masks[ri].soft[i] > 200 ? 1 : 0) * (subj ? (subj[i] < 60 ? 1 : 0) : 1)
    return fillFrom(plate, known)
  })
  // the union box of all regions
  let x0 = W, y0 = H, x1 = 0, y1 = 0
  for (const r of regions) for (const [x, y] of r.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  x0 = Math.max(0, Math.floor(x0) - 4); y0 = Math.max(0, Math.floor(y0) - 4); x1 = Math.min(W, Math.ceil(x1) + 4); y1 = Math.min(H, Math.ceil(y1) + 4)
  const bw = x1 - x0, bh = y1 - y0
  const box = { x: x0, y: y0, dir }
  if (fs.existsSync(path.join(dir, `${String(frames - 1).padStart(4, "0")}.png`))) return box
  fs.mkdirSync(dir, { recursive: true })

  const at = (x, y, k) => {
    x = Math.max(0, Math.min(W - 1.001, x)); y = Math.max(0, Math.min(H - 1.001, y))
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = (yi * W + xi) * 3 + k
    return plate[i] * (1 - fx) * (1 - fy) + plate[i + 3] * fx * (1 - fy) + plate[i + W * 3] * (1 - fx) * fy + plate[i + W * 3 + 3] * fx * fy
  }
  // per-region, per-pixel fields that do not change over time
  const fields = regions.map((r, ri) => {
    const d = { ...DEF[r.kind], ...r }
    const n1 = noise2(11 + ri), n2 = noise2(23 + ri), n3 = noise2(37 + ri)
    const vx = new Float32Array(bw * bh), vy = new Float32Array(bw * bh), ph = new Float32Array(bw * bh)
    const [dx, dy] = r.dir ?? [1, 0], dl = Math.hypot(dx, dy) || 1
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++) {
        const X = x + x0, Y = y + y0, i = y * bw + x
        if (r.kind === "water") { ph[i] = n1(X / 40, Y / 12) * 6.283; continue }
        if (r.kind === "rays") {
          const [cx, cy] = r.center, ex = X - cx, ey = Y - cy, el = Math.hypot(ex, ey) || 1, sp = d.speed * (0.7 + 0.6 * n2(X / d.scale, Y / d.scale))
          vx[i] = (ex / el) * sp; vy[i] = (ey / el) * sp; ph[i] = n3(X / (d.scale * 1.7), Y / (d.scale * 1.7))
          continue
        }
        const a = (n1(X / d.scale, Y / d.scale) - 0.5) * 2 * d.swirl, sp = d.speed * (0.65 + 0.7 * n2(X / d.scale + 9, Y / d.scale))
        const c = Math.cos(a), s = Math.sin(a), ux = dx / dl, uy = dy / dl
        vx[i] = (ux * c - uy * s) * sp; vy[i] = (ux * s + uy * c) * sp
        ph[i] = n3(X / (d.scale * 1.7), Y / (d.scale * 1.7))
      }
    return { d, vx, vy, ph, nG: noise2(51 + ri) }
  })
  const out = Buffer.alloc(bw * bh * 4)
  for (let f = 0; f < frames; f++) {
    const t = f / fps
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++) {
        const X = x + x0, Y = y + y0, p = Y * W + X, i = y * bw + x
        let c = [plate[p * 3], plate[p * 3 + 1], plate[p * 3 + 2]], alpha = 0
        for (let ri = 0; ri < regions.length; ri++) {
          const wgt = masks[ri].soft[p] / 255
          if (wgt <= 0) continue
          const hold = cl((masks[ri].hold[p] / 255 - 0.5) * 2.2)
          const { d, vx, vy, ph, nG } = fields[ri]
          let s
          if (regions[ri].kind === "water") {
            const wob = d.amp * hold * (Math.sin(Y * 0.21 - t * 2.3 + ph[i]) + 0.5 * Math.sin(Y * 0.47 + t * 3.1 + ph[i] * 1.7))
            s = [0, 1, 2].map((k) => at(X + wob, Y + wob * 0.15, k))
            const l = (s[0] + s[1] + s[2]) / 3
            const g = 1 + d.glint * hold * cl((l - 110) / 90) * (nG(X / 26 + t * 0.6, Y / 7 - t * 0.9) - 0.5) * 2
            s = s.map((v) => Math.min(255, v * g))
          } else if (regions[ri].kind === "clouds" && regions[ri].style) {
            // non-looping cloud motion: one sample per pixel, so the clouds stay sharp
            const st = regions[ri].style, [ux0, uy0] = regions[ri].dir ?? [1, 0], ul = Math.hypot(ux0, uy0) || 1, ux = ux0 / ul, uy = uy0 / ul
            const sp = regions[ri].speed ?? 14
            let sx = X, sy = Y, g = 1
            if (st === "drift" || st === "driftbillow") { sx -= ux * sp * t * hold; sy -= uy * sp * t * hold }
            if (st === "billow") { sx -= vx[i] * t * hold * 1.4; sy -= vy[i] * t * hold * 1.4 }
            if (st === "driftbillow") { sx -= vx[i] * t * hold * 0.6; sy -= vy[i] * t * hold * 0.6 }
            if (st === "light") {
              sx -= ux * 4 * t * hold
              g = 1 + 0.22 * hold * (nG((X - ux * 40 * t) / 230, (Y - uy * 40 * t) / 150) - 0.5) * 2
            }
            if (st === "storm") {
              // drift + billow + approach: the sky rolls towards the viewer while the wind carries it
              const [ax, ay] = regions[ri].anchor ?? [800, 500], k = 1 + 0.03 * t * hold
              sx = ax + (X - ax) / k - ux * sp * t * hold - vx[i] * t * hold * 0.6
              sy = ay + (Y - ay) / k - uy * sp * t * hold - vy[i] * t * hold * 0.6
            }
            if (st === "approach") {
              // the sky grows slowly about a point on the horizon: clouds rolling towards the viewer
              const [ax, ay] = regions[ri].anchor ?? [800, 500], k = 1 + 0.035 * t * hold
              sx = ax + (X - ax) / k - ux * 5 * t * hold; sy = ay + (Y - ay) / k
            }
            const sky = skies[ri]
            const sam = (x, y, k) => {
              x = Math.max(0, Math.min(W - 1.001, x)); y = Math.max(0, Math.min(H - 1.001, y))
              const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, j = (yi * W + xi) * 3 + k
              return sky[j] * (1 - fx) * (1 - fy) + sky[j + 3] * fx * (1 - fy) + sky[j + W * 3] * (1 - fx) * fy + sky[j + W * 3 + 3] * fx * fy
            }
            s = [0, 1, 2].map((k) => Math.min(255, sam(sx, sy, k) * g))
          } else {
            const T = d.period, p0 = (t / T + ph[i]) % 1, p1 = (p0 + 0.5) % 1
            const w0 = 1 - Math.abs(2 * p0 - 1)
            const o0 = (p0 - 0.5) * T * hold, o1 = (p1 - 0.5) * T * hold
            s = [0, 1, 2].map((k) => at(X - vx[i] * o0, Y - vy[i] * o0, k) * w0 + at(X - vx[i] * o1, Y - vy[i] * o1, k) * (1 - w0))
            if (regions[ri].kind === "rays") {
              // pulses of light running outwards along the rays, strongest on the bright ones
              const [cx, cy] = regions[ri].center, rr = Math.hypot(X - cx, Y - cy), l = (s[0] + s[1] + s[2]) / 3
              const g = 1 + d.pulse * hold * cl((l - 50) / 90) * Math.sin(rr * 0.022 - t * 3.2 + ph[i] * 4)
              s = s.map((v) => Math.min(255, v * g))
            }
          }
          c = c.map((v, k) => v * (1 - wgt) + s[k] * wgt)
          alpha = Math.max(alpha, wgt)
        }
        out[i * 4] = Math.round(c[0]); out[i * 4 + 1] = Math.round(c[1]); out[i * 4 + 2] = Math.round(c[2]); out[i * 4 + 3] = Math.round(alpha * 255)
      }
    await sharp(out, { raw: { width: bw, height: bh, channels: 4 } }).png({ compressionLevel: 1 }).toFile(path.join(dir, `${String(f).padStart(4, "0")}.png`))
  }
  return box
}
