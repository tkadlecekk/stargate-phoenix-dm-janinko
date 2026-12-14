// The closing title's picture rebuilt round the opening shot's gate (scripts/full-gate.mjs):
// the old gate there was not the opening's design and was squashed (450 x 400 px).
//
//   node scripts/end-gate.mjs <title.webp> <plate.png> <horizon.png> <gate.png> <out.png> [raise]
//
//   title    the closing picture as it was (phoenix in front of the old gate)
//   plate    the same picture with the phoenix and the gate removed (an image-model edit)
//   horizon  the same picture with only the phoenix removed: its event horizon is reused
//   gate     the full ring from full-gate.mjs (chevron at 12, transparent inside and out)
//   raise    px the whole scene moves up (the reflective plain is stretched to fill the bottom)
//
// Layers, bottom up: the picture (the plate inside the old gate's footprint), the old event
// horizon stretched from its ellipse into the new circle, a faint teal glow, the new ring, and the
// phoenix keyed out of the original by the colour of its fire (orange/yellow, or white-hot and
// warm), with the old gate's lamps cut out of the key.
import sharp from "sharp"

const [TITLE, PLATE, HORIZON, GATE, OUT, RAISE = "0"] = process.argv.slice(2)
const W = 1600, H = 900
const OLD = { cx: 802, cy: 447, rx: 242, ry: 216 } // the old gate's footprint, chevrons and glow included
const OLD_IN = { cx: 802, cy: 466, rx: 156, ry: 134 } // its event horizon (a little inside its edge)
const NEW = { cx: 802, cy: 402, r: 236 } // the new ring: as wide as the old, standing on the dais (bottom 638)
const R_IN = NEW.r * (806 / 1084) // full-gate.mjs's inner edge / outer rim
const LAMPS = [[800, 270], [652, 330], [945, 328], [590, 460], [1007, 460], [637, 592], [963, 590], [800, 632]] // the old gate's
const PLAIN = 680 // where the reflective plain starts below the dais

const raw = async (f) => (await sharp(f).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer())
const [O, P, E] = await Promise.all([raw(TITLE), raw(PLATE), raw(HORIZON)])
const cl = (v) => Math.max(0, Math.min(1, v))
const smooth = (e0, e1, x) => { const t = cl((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t) }
const bil = (img, x, y, k) => {
  const x0 = Math.max(0, Math.min(W - 2, Math.floor(x))), y0 = Math.max(0, Math.min(H - 2, Math.floor(y)))
  const fx = cl(x - x0), fy = cl(y - y0), at = (xx, yy) => img[(yy * W + xx) * 3 + k]
  return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy
}

// the phoenix as a layer (scripts/title-phoenix.mjs: design/gate/title-phoenix.png), if PHOENIX names one;
// where the original's own phoenix was, the plate shows (widened and softened, so no fringe stays)
const PH = process.env.PHOENIX ? await sharp(process.env.PHOENIX).resize(W, H, { fit: "fill" }).ensureAlpha().raw().toBuffer() : null
const oldKey = Buffer.alloc(W * H)
if (PH)
  for (let i = 0; i < W * H; i++) {
    const R = O[i * 3], G = O[i * 3 + 1], B = O[i * 3 + 2]
    const a = Math.max(cl(((R - B) / (R + 1) - 0.55) / 0.2) * cl((R - 50) / 60), cl((R - B + 10) / 20) * cl((R - 180) / 40) * cl((G - B + 5) / 15))
    const x = i % W, y = (i / W) | 0
    const diff = Math.abs(R - P[i * 3]) + Math.abs(G - P[i * 3 + 1]) + Math.abs(B - P[i * 3 + 2]) // the bird's dim fringe: wherever the original differs from the plate
    oldKey[i] = (a > 0.004 || diff > 45) && Math.hypot((x - OLD.cx) / 800, (y - 380) / 420) < 1 ? 255 : 0
  }
// the old bird's mask, grown by 12 px and softened (sharp's own dilate returns nothing on a 1-channel raw buffer)
const spread = (src, r, max) => {
  const tmp = new Float32Array(W * H), out = Buffer.alloc(W * H)
  const pass = (from, to, horizontal) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let acc = max ? 0 : 0, n = 0
        for (let d = -r; d <= r; d++) {
          const xx = horizontal ? x + d : x, yy = horizontal ? y : y + d
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
          const v = from[yy * W + xx]
          acc = max ? Math.max(acc, v) : acc + v; n++
        }
        to[y * W + x] = max ? acc : acc / n
      }
  }
  const t2 = new Float32Array(W * H)
  pass(src, tmp, true); pass(tmp, t2, false)
  for (let i = 0; i < W * H; i++) out[i] = Math.round(t2[i])
  return out
}
const oldBird = PH ? spread(spread(oldKey, 12, true), 4, false) : Buffer.alloc(W * H)

// 1. the picture, with the plate where the old gate stood
const base = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - OLD.cx) / OLD.rx, (y - OLD.cy) / OLD.ry)
    const m = Math.max(1 - smooth(1.0, 1.08, d), oldBird[y * W + x] / 255)
    const p = (y * W + x) * 3
    for (let k = 0; k < 3; k++) base[p + k] = Math.round(O[p + k] * (1 - m) + P[p + k] * m)
  }

// 2. the event horizon: the old ellipse stretched into the new circle, with a soft teal glow round
// the ring's outside
const top = Buffer.alloc(W * H * 4)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const dx = x - NEW.cx, dy = y - NEW.cy, r = Math.hypot(dx, dy), q = (y * W + x) * 4
    if (r < R_IN + 3) {
      const sx = OLD_IN.cx + (dx * OLD_IN.rx) / R_IN, sy = OLD_IN.cy + (dy * OLD_IN.ry) / R_IN
      for (let k = 0; k < 3; k++) top[q + k] = Math.round(bil(E, sx, sy, k))
      top[q + 3] = 255
    } else {
      const g = 0.55 * Math.exp(-(((r - NEW.r) / 14) ** 2)) * (r > NEW.r - 4 ? 1 : 0)
      const c = [60, 220, 235]
      for (let k = 0; k < 3; k++) top[q + k] = c[k]
      top[q + 3] = Math.round(g * 255 * smooth(NEW.cy + NEW.r - 30, NEW.cy + NEW.r - 70, y)) // not on the dais
    }
  }

// 3. the ring, a shade cooler, to sit in the night
const ringPx = Math.round(2200 * (NEW.r / 1094))
const ring = await sharp(GATE).resize(ringPx, ringPx).linear([0.97, 1.0, 1.08], [0, 0, 2]).png().toBuffer()

// 3b. light on it, added (screen): the event horizon's teal on the ring's inner edge, fading
// outwards, and the glow of the nine lit chevron lamps (at 12 and every 40 degrees)
const R_LAMP = NEW.r * (1052 / 1084)
const lampAt = [...Array(9).keys()].map((n) => { const a = (n * 40 * Math.PI) / 180; return [NEW.cx + R_LAMP * Math.sin(a), NEW.cy - R_LAMP * Math.cos(a)] })
const light = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const r = Math.hypot(x - NEW.cx, y - NEW.cy), p = (y * W + x) * 3
    const rim = r > R_IN - 2 && r < NEW.r ? 0.55 * Math.exp(-(r - R_IN) / 9) : 0
    let lamp = 0
    for (const [lx, ly] of lampAt) lamp += Math.exp(-((Math.hypot(x - lx, y - ly) / 9) ** 2))
    lamp = Math.min(1, lamp) * 0.8
    const c = [rim * 40 + lamp * 255, rim * 200 + lamp * 120, rim * 215 + lamp * 30]
    for (let k = 0; k < 3; k++) light[p + k] = Math.round(Math.min(255, c[k]))
  }

// 4. the phoenix, keyed out of the original by the colour of its fire
const fx = Buffer.alloc(W * H * 4)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const p = (y * W + x) * 3, q = (y * W + x) * 4
    const R = O[p], G = O[p + 1], B = O[p + 2]
    const a1 = cl(((R - B) / (R + 1) - 0.55) / 0.2) * cl((R - 50) / 60)
    const a2 = cl((R - B + 10) / 20) * cl((R - 180) / 40) * cl((G - B + 5) / 15)
    let a = Math.max(a1, a2)
    for (const [lx, ly] of LAMPS) a *= smooth(20, 27, Math.hypot(x - lx, y - ly))
    a *= 1 - smooth(1.0, 1.15, Math.hypot((x - OLD.cx) / 560, (y - 380) / 260)) // only round the gate
    fx[q] = R; fx[q + 1] = G; fx[q + 2] = B; fx[q + 3] = Math.round(a * 255)
    if (PH) for (let k = 0; k < 4; k++) fx[q + k] = PH[q + k]
  }

const pic = await sharp(base, { raw: { width: W, height: H, channels: 3 } })
  .composite([
    { input: top, raw: { width: W, height: H, channels: 4 } },
    { input: ring, left: Math.round(NEW.cx - ringPx / 2), top: Math.round(NEW.cy - ringPx / 2) },
    { input: light, raw: { width: W, height: H, channels: 3 }, blend: "screen" },
    { input: fx, raw: { width: W, height: H, channels: 4 } },
  ])
  .removeAlpha()
  .png()
  .toBuffer()

// 5. raise the scene: the top `raise` px of sky go, the plain is stretched to fill the bottom
const sh = Number(RAISE)
const save = (img) => (OUT.endsWith(".webp") ? img.webp({ quality: 94 }) : img).toFile(OUT)
if (!sh) await save(sharp(pic))
else {
  const upper = await sharp(pic).extract({ left: 0, top: sh, width: W, height: PLAIN - sh }).png().toBuffer()
  const plain = await sharp(pic).extract({ left: 0, top: PLAIN, width: W, height: H - PLAIN }).resize(W, H - PLAIN + sh, { fit: "fill" }).png().toBuffer()
  await sharp({ create: { width: W, height: H, channels: 3, background: "#000" } })
    .composite([{ input: upper, left: 0, top: 0 }, { input: plain, left: 0, top: PLAIN - sh }])
    .png()
    .toBuffer()
    .then((b) => save(sharp(b)))
}
console.log(`${OUT}: ring ${ringPx} px at (${NEW.cx}, ${NEW.cy - sh})`)
