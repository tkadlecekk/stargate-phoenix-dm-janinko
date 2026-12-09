// Derived pictures for the intro's shot effects (the source pictures are never changed):
//   light <picture> <x> <y> <radius>   <name>-dim.webp and <name>-lit.webp: the scene with a
//                                      light source at x, y (px) turned down / up, for a flicker
//                                      (the renderer blends between them over time)
//   blur <name>-plate.webp [sigma]     <name>-plate-blur.webp: the parallax plate out of focus,
//                                      for a rack focus onto the subject
// Usage: node scripts/fx-layers.mjs <command> ...
import path from "node:path"
import { createRequire } from "node:module"
const sharp = createRequire(import.meta.url)("sharp")
const [, , CMD, SRC, ...ARGS] = process.argv
const dir = path.dirname(SRC)
const name = path.basename(SRC).replace(/\.[^.]+$/, "")

if (CMD === "light") {
  const [X, Y, RAD] = ARGS.map(Number)
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height
  const dim = Buffer.alloc(W * H * 3), lit = Buffer.alloc(W * H * 3)
  const warm = [255, 150, 60]
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const g = Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / (2 * RAD * RAD)) // the light's reach
      const p = (y * W + x) * 3
      for (let k = 0; k < 3; k++) {
        const v = data[p + k]
        dim[p + k] = Math.round(v * (1 - 0.22 * g))
        lit[p + k] = Math.min(255, Math.round(v * (1 + 0.3 * g) + warm[k] * 0.07 * g))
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
} else {
  console.error("usage: fx-layers.mjs light <picture> <x> <y> <radius> | blur <plate> [sigma]")
  process.exit(1)
}
