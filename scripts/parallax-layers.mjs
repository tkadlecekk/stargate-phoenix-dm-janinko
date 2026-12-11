// Split a shot's picture into two layers for a parallax move (the subject grows a little faster
// than its surroundings during the shot):
//   <name>-fg.png     the subject: the picture with the mask as alpha
//   <name>-plate.webp the surroundings: the picture with the subject's place filled in from its
//                     edges (push-pull fill). Only a thin band of it ever shows - where the growing
//                     subject no longer covers its old place - so a soft fill is enough.
// The mask is a greyscale picture of the same size, white = subject (made with
// `rembg i -m birefnet-general -om <picture> <mask.png>`).
// Optionally a third, nearest plane: give a depth map (white = near, from `depth <picture> <out>`)
// and a threshold; what is nearer than it and not the subject becomes <name>-near.png.
// Usage: node scripts/parallax-layers.mjs <picture> <mask.png> <out-dir> [<depth.png> <threshold 0-1>]
import path from "node:path"
import { createRequire } from "node:module"
const sharp = createRequire(import.meta.url)("sharp")
const [, , SRC, MASK, OUT, DEPTH, THR] = process.argv
const name = path.basename(SRC).replace(/\.[^.]+$/, "")
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width, H = info.height
const subject = await sharp(MASK).greyscale().resize(W, H).raw().toBuffer()
// everything taken out of the plate: the subject, and the near plane if there is one
const mask = Buffer.from(subject)
if (DEPTH) {
  const depth = await sharp(DEPTH).greyscale().resize(W, H).raw().toBuffer()
  const t = Number(THR) * 255
  const near = Buffer.alloc(W * H * 4)
  for (let p = 0; p < W * H; p++) {
    const a = Math.max(0, Math.min(1, (depth[p] - t + 10) / 20)) * (1 - subject[p] / 255)
    near[p * 4] = data[p * 3]; near[p * 4 + 1] = data[p * 3 + 1]; near[p * 4 + 2] = data[p * 3 + 2]; near[p * 4 + 3] = Math.round(a * 255)
    mask[p] = Math.max(subject[p], Math.round(a * 255))
  }
  await sharp(near, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(OUT, `${name}-near.png`))
}

// subject
const fg = Buffer.alloc(W * H * 4)
for (let p = 0; p < W * H; p++) {
  fg[p * 4] = data[p * 3]; fg[p * 4 + 1] = data[p * 3 + 1]; fg[p * 4 + 2] = data[p * 3 + 2]; fg[p * 4 + 3] = subject[p]
}
await sharp(fg, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(OUT, `${name}-fg.png`))

// the hole: the mask, grown by a few pixels so no fringe of the subject stays in the plate
const GROW = 6
const hole = await sharp(mask, { raw: { width: W, height: H, channels: 1 } }).blur(GROW).extractChannel(0).raw().toBuffer()
// known pixels = outside the hole, as weights
let level = { w: W, h: H, c: new Float32Array(W * H * 3), a: new Float32Array(W * H) }
for (let p = 0; p < W * H; p++) {
  const a = hole[p] > 12 ? 0 : 1
  level.a[p] = a
  for (let k = 0; k < 3; k++) level.c[p * 3 + k] = data[p * 3 + k] * a
}
// push: halve until tiny, averaging only known pixels (premultiplied)
const pyr = [level]
while (level.w > 4 && level.h > 4) {
  const w = Math.ceil(level.w / 2), h = Math.ceil(level.h / 2)
  const n = { w, h, c: new Float32Array(w * h * 3), a: new Float32Array(w * h) }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0; const c = [0, 0, 0]
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const sx = Math.min(level.w - 1, 2 * x + dx), sy = Math.min(level.h - 1, 2 * y + dy), s = sy * level.w + sx
          a += level.a[s]; for (let k = 0; k < 3; k++) c[k] += level.c[s * 3 + k]
        }
      const q = y * w + x
      n.a[q] = a / 4; for (let k = 0; k < 3; k++) n.c[q * 3 + k] = c[k] / 4
    }
  pyr.push(n)
  level = n
}
// pull: from the coarsest up, fill what is missing with the (bilinear) coarser level
for (let l = pyr.length - 2; l >= 0; l--) {
  const f = pyr[l], g = pyr[l + 1]
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const gx = Math.min(g.w - 1.001, Math.max(0, (x + 0.5) / 2 - 0.5)), gy = Math.min(g.h - 1.001, Math.max(0, (y + 0.5) / 2 - 0.5))
      const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0
      const at = (xx, yy, k) => (k < 3 ? g.c[(yy * g.w + xx) * 3 + k] : g.a[yy * g.w + xx])
      const bil = (k) => (at(x0, y0, k) * (1 - fx) + at(x0 + 1, y0, k) * fx) * (1 - fy) + (at(x0, y0 + 1, k) * (1 - fx) + at(x0 + 1, y0 + 1, k) * fx) * fy
      const q = y * f.w + x, a = Math.min(1, f.a[q]), ga = bil(3)
      if (a >= 1 || ga <= 0) continue
      for (let k = 0; k < 3; k++) f.c[q * 3 + k] = f.c[q * 3 + k] + (1 - a) * (bil(k) / ga)
      f.a[q] = 1
    }
}
const plate = Buffer.alloc(W * H * 3)
const top = pyr[0]
for (let p = 0; p < W * H; p++) {
  const a = Math.max(1e-6, top.a[p])
  for (let k = 0; k < 3; k++) plate[p * 3 + k] = Math.max(0, Math.min(255, Math.round(top.c[p * 3 + k] / a)))
}
await sharp(plate, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 92 }).toFile(path.join(OUT, `${name}-plate.webp`))
console.log(`${name}: fg + plate in ${OUT}`)
