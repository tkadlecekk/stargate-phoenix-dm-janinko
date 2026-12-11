// Derived pictures for the intro's shot effects (the source pictures are never changed):
//   light <picture> <x> <y> <radius> [strength] [warm|teal|cool]
//                                      <name>-dim.webp and <name>-lit.webp: the scene with a
//                                      light source at x, y (px) turned down / up, for a flicker,
//                                      a pulse or a lightning flash (the renderer blends between
//                                      them over time)
//   blur <name>-plate.webp [sigma]     <name>-plate-blur.webp: the parallax plate out of focus,
//                                      for a rack focus onto the subject
//   fog <picture> [opacity]            <name>-fog.png: a band of soft mist, twice the picture's
//                                      width, thickest near the ground, tinted by the scene, for
//                                      the renderer to drift sideways across the picture
// Usage: node scripts/fx-layers.mjs <command> ...
import path from "node:path"
import { createRequire } from "node:module"
const sharp = createRequire(import.meta.url)("sharp")
const [, , CMD, SRC, ...ARGS] = process.argv
const dir = path.dirname(SRC)
const name = path.basename(SRC).replace(/\.[^.]+$/, "")
const TINTS = { warm: [255, 150, 60], teal: [80, 230, 255], cool: [190, 215, 255] }

if (CMD === "light") {
  const [X, Y, RAD] = ARGS.slice(0, 3).map(Number)
  const S = Number(ARGS[3] ?? 1)
  const tint = TINTS[ARGS[4] ?? "warm"]
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  const dim = Buffer.alloc(W * H * 3), lit = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const g = Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / (2 * RAD * RAD)) // the light's reach
      const p = (y * W + x) * 3
      for (let k = 0; k < 3; k++) {
        const v = data[p + k]
        dim[p + k] = Math.round(v * (1 - 0.22 * S * g))
        lit[p + k] = Math.min(255, Math.round(v * (1 + 0.3 * S * g) + tint[k] * 0.07 * S * g))
      }
    }
  const raw = { raw: { width: W, height: H, channels: 3 } }
  await sharp(dim, raw).webp({ quality: 92 }).toFile(path.join(dir, `${name}-dim.webp`))
  await sharp(lit, raw).webp({ quality: 92 }).toFile(path.join(dir, `${name}-lit.webp`))
  console.log(`${name}: dim + lit`)
} else if (CMD === "blur") {
  const sigma = Number(ARGS[0] ?? 6)
  await sharp(SRC).blur(sigma).webp({ quality: 92 }).toFile(path.join(dir, `${name}-blur.webp`))
  console.log(`${name}: blur ${sigma}`)
} else if (CMD === "fog") {
  const OP = Number(ARGS[0] ?? 0.35)
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  // the mist's colour: the scene's lower third, lifted towards white
  const c = [0, 0, 0]
  let n = 0
  for (let y = Math.floor(H * 0.66); y < H; y += 3) for (let x = 0; x < W; x += 3) { const p = (y * W + x) * 3; for (let k = 0; k < 3; k++) c[k] += data[p + k]; n++ }
  const col = c.map((v) => Math.round((v / n) * 0.5 + 255 * 0.35))
  // value noise, several octaves, tiling across the double width
  const FW = W * 2
  let seed = 7
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const octave = (cell) => {
    const gw = Math.ceil(FW / cell) + 1, gh = Math.ceil(H / cell) + 2
    const g = Array.from({ length: gw * gh }, rnd)
    return (x, y) => {
      const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const at = (i, j) => g[(j % gh) * gw + (i % (gw - 1))]
      return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy
    }
  }
  const oct = [[octave(420), 0.55], [octave(180), 0.3], [octave(70), 0.15]]
  const out = Buffer.alloc(FW * H * 4)
  for (let y = 0; y < H; y++) {
    const ground = Math.pow(y / H, 1.6) // thicker near the bottom
    for (let x = 0; x < FW; x++) {
      let v = 0
      for (const [f, w] of oct) v += f(x, y * 1.8) * w // flattened: banks of mist
      const a = Math.max(0, (v - 0.38) / 0.62) * ground * OP
      const o = (y * FW + x) * 4
      out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = Math.round(Math.min(1, a) * 255)
    }
  }
  await sharp(out, { raw: { width: FW, height: H, channels: 4 } }).blur(6).png().toFile(path.join(dir, `${name}-fog.png`))
  console.log(`${name}: fog ${OP}`)
} else {
  console.error("usage: fx-layers.mjs light <picture> <x> <y> <radius> [strength] [warm|teal|cool] | blur <plate> [sigma] | fog <picture> [opacity]")
  process.exit(1)
}
