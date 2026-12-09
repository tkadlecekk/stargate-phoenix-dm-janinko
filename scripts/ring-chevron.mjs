// Cut the chevron that locks in the opening shot out of the opening picture as three layers with
// the same box (all laid at the same x, y over the picture):
//   intro-ring-chevron-bed.png  what lies under the chevron (the outer ring copied from beside it),
//                               so the chevron can move without leaving a hole
//   intro-ring-chevron-plate.png the lamp plate inside the V (stays put)
//   intro-ring-chevron.png      the lock: the V around the plate (moves)
//   intro-ring-chevron-lamp.png the chevron's lamp lit (orange), with a soft glow
// Usage: node scripts/ring-chevron.mjs [debug.png]
import { createRequire } from "node:module"
const sharp = createRequire(import.meta.url)("sharp")
const ROOT = new URL("..", import.meta.url).pathname
const ART = ROOT + "sessions/art/"
const CX = 1212.4, CY = 1067 // ring centre (fitted on the inner edge, rms 1.2 px)
const C = -56.05 // the chevron's clock angle (picture turned by -16 degrees)
// the layers' box in the picture, and the outlines in it (px, traced on a 4x enlargement)
const X0 = 215, Y0 = 330, BW = 258, BH = 278
// the two bars of the V and the lamp plate between them, up to the gate's outer rim
const CHEVRON = [[137, 110], [155, 82], [172, 65], [190, 96], [186, 106], [210, 185], [217, 206], [210, 214], [150, 219], [100, 227], [52, 241], [45, 234], [60, 209], [77, 186], [85, 180]]
const LAMP = [[136, 125], [100, 178], [173, 183]]
// the fixed lamp plate inside the V, up to the bars' inner edges; the rest of CHEVRON is the lock
const PLATE = [[137, 113], [86, 182], [185, 190]]
const BESIDE = 7.2 // the bed is copied from this many degrees beside the chevron, on the same side
const svgPoly = (poly, fill) => `<polygon points="${poly.map(([x, y]) => `${x},${y}`).join(" ")}" fill="${fill}"/>`
const { data, info } = await sharp(ART + "intro-ring.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width, H = info.height
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${BW}" height="${BH}">${body}</svg>`)
const mask = async (poly, grow = 0, blur = 0.6) => {
  let m = sharp(svg(svgPoly(poly, "#fff") + (grow ? `` : ""))).greyscale()
  if (blur) m = m.blur(blur)
  return (await m.raw().toBuffer())
}
const bilinear = (sx, sy, k) => {
  const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0
  const p = (yy, xx) => data[(Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))) * 3 + k]
  return (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) + (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy
}
const chevA = await mask(CHEVRON)
// the bed has the chevron's own outline, so at rest the chevron covers it exactly
const bedA = chevA
// the lamp burns hottest in its middle
const LC = [0, 1].map((k) => LAMP.reduce((s, p) => s + p[k], 0) / LAMP.length)
const LR = Math.max(...LAMP.map(([x, y]) => Math.hypot(x - LC[0], y - LC[1])))
const lampA = await mask(LAMP, 0, 1.2)
const plateA = await mask(PLATE, 0, 0.6)
const plate = Buffer.alloc(BW * BH * 4)
const chev = Buffer.alloc(BW * BH * 4), bed = Buffer.alloc(BW * BH * 4), lamp = Buffer.alloc(BW * BH * 4)
for (let j = 0; j < BH; j++)
  for (let i = 0; i < BW; i++) {
    const x = X0 + i, y = Y0 + j, o = (j * BW + i) * 4, m = j * BW + i
    if (x < 0 || y < 0 || x >= W || y >= H) continue
    const src = (y * W + x) * 3
    // chevron: the picture under the mask
    // the lock: the V's bars, without the plate; the plate stays put
    chev[o] = data[src]; chev[o + 1] = data[src + 1]; chev[o + 2] = data[src + 2]; chev[o + 3] = Math.round(chevA[m] * (1 - plateA[m] / 255))
    plate[o] = data[src]; plate[o + 1] = data[src + 1]; plate[o + 2] = data[src + 2]; plate[o + 3] = Math.min(chevA[m], plateA[m])
    // bed: the same radius, BESIDE degrees further out on the same side of the centre line
    const dx = x - CX, dy = y - CY, r = Math.hypot(dx, dy)
    const a = (Math.atan2(dx, -dy) * 180) / Math.PI
    const a2 = ((a + (a >= C ? BESIDE : -BESIDE)) * Math.PI) / 180
    const sx = CX + r * Math.sin(a2), sy = CY - r * Math.cos(a2)
    // darkened: what shows when the chevron lifts reads as the shadowed socket it sits in
    for (let k = 0; k < 3; k++) bed[o + k] = Math.round(0.3 * bilinear(sx, sy, k))
    bed[o + 3] = bedA[m]
    // lamp: the plate's own texture, lit orange (brighter towards the middle)
    const L = (0.3 * data[src] + 0.59 * data[src + 1] + 0.11 * data[src + 2]) / 255
    const core = Math.max(0, 1 - Math.hypot(i - LC[0], j - LC[1]) / LR) // 1 in the middle, 0 at the corners
    const lit = 0.45 + 1.4 * L + 0.35 * core
    const hue = [255, 105 + 95 * core * core, 22 + 70 * core * core]
    for (let k = 0; k < 3; k++) lamp[o + k] = Math.min(255, Math.round(hue[k] * lit))
    lamp[o + 3] = lampA[m]
  }
// glow: the light the lamp throws on the chevron's own bars, added to the picture (baked: the
// chevron is at rest when the lamp comes on), kept inside the chevron
const glowA = await sharp(svg(svgPoly(LAMP, "#fff"))).greyscale().blur(7).raw().toBuffer()
const lampOut = Buffer.alloc(BW * BH * 4)
for (let m = 0; m < BW * BH; m++) {
  const o = m * 4, la = lamp[o + 3] / 255, g = (glowA[m] / 255) * (chevA[m] / 255)
  const glow = [255, 105, 20].map((c, k) => Math.min(255, chev[o + k] + c * 0.35 * g))
  const a = Math.max(la, Math.min(1, g * 4))
  if (a <= 0) continue
  for (let k = 0; k < 3; k++) lampOut[o + k] = Math.round(la * lamp[o + k] + (1 - la) * glow[k])
  lampOut[o + 3] = Math.round(a * 255)
}
const raw = { raw: { width: BW, height: BH, channels: 4 } }
await sharp(chev, raw).png().toFile(ART + "intro-ring-chevron.png")
await sharp(plate, raw).png().toFile(ART + "intro-ring-chevron-plate.png")
await sharp(bed, raw).png().toFile(ART + "intro-ring-chevron-bed.png")
await sharp(lampOut, raw).png().toFile(ART + "intro-ring-chevron-lamp.png")
// the chevron's outward direction (for the renderer's move), per pixel of travel
const t = (C * Math.PI) / 180
console.log(JSON.stringify({ x: X0, y: Y0, w: BW, h: BH, outward: [+Math.sin(t).toFixed(4), +(-Math.cos(t)).toFixed(4)] }))
const DEBUG = process.argv[2]
if (DEBUG) {
  const crop = await sharp(ART + "intro-ring.webp").extract({ left: X0, top: Y0, width: BW, height: BH }).png().toBuffer()
  const magenta = await sharp({ create: { width: BW, height: BH, channels: 3, background: "#f0f" } }).png().toBuffer()
  const tiles = [
    crop,
    await sharp(magenta).composite([{ input: ART + "intro-ring-chevron.png" }]).png().toBuffer(),
    await sharp(crop).composite([{ input: ART + "intro-ring-chevron-bed.png" }]).png().toBuffer(),
    await sharp(crop).composite([{ input: ART + "intro-ring-chevron-bed.png" }, { input: ART + "intro-ring-chevron-plate.png" }, { input: ART + "intro-ring-chevron.png", left: Math.round(14 * Math.sin(t)) + 0, top: Math.round(-14 * Math.cos(t)) + 0 }]).png().toBuffer(),
    await sharp(crop).composite([{ input: ART + "intro-ring-chevron-lamp.png" }]).png().toBuffer(),
  ]
  await sharp({ create: { width: BW * 5 + 40, height: BH, channels: 3, background: "#222" } })
    .composite(tiles.map((b, i) => ({ input: b, left: i * (BW + 10), top: 0 })))
    .png().toFile(DEBUG)
}
