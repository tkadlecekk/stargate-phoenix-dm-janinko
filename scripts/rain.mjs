// Falling rain for a rainy shot: two sheets of thin streaks (far: fine, dim, slower; near: longer,
// brighter, faster) scrolled over the picture in front of everything, before the camera move.
//
// A shot carries rain = { angle?, density?, opacity?, tint? } in intro/timeline.json:
//   angle    degrees from vertical the rain falls at (+ = towards the right), default 12
//   density  streaks per sheet, default 900
//   opacity  of the brightest streaks, default 0.35
//   tint     [r, g, b] of the streaks, default a pale blue-white
// rainTiles() draws each sheet as a 3200 x 1800 picture (a 1600 x 900 tile, 2 x 2): scrolled by
// whole tiles it repeats seamlessly, so the overlay never runs out.
import sharp from "sharp"

const W = 1600, H = 900

function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

async function sheet(file, { angle, count, len, width, opacity, tint, seed }) {
  const r = rng(seed), a = (angle * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a)
  let lines = ""
  for (let n = 0; n < count; n++) {
    const x = r() * W, y = r() * H, l = len * (0.6 + 0.8 * r()), o = opacity * (0.35 + 0.65 * r())
    // drawn in all four tiles so the 2 x 2 picture repeats exactly
    for (const [ox, oy] of [[0, 0], [W, 0], [0, H], [W, H]])
      for (const [wx, wy] of [[0, 0], [-W, 0], [0, -H], [-W, -H], [W, 0], [0, H]])
        lines += `<line x1="${(x + ox + wx).toFixed(1)}" y1="${(y + oy + wy).toFixed(1)}" x2="${(x + ox + wx + dx * l).toFixed(1)}" y2="${(y + oy + wy + dy * l).toFixed(1)}" stroke-opacity="${o.toFixed(2)}"/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * W}" height="${2 * H}"><g stroke="rgb(${tint.join(",")})" stroke-width="${width}" stroke-linecap="round">${lines}</g></svg>`
  await sharp(Buffer.from(svg)).png().toFile(file)
}

// returns [{ file, vx, vy }] for the far and the near sheet; vx, vy px/s in the 1600 x 900 picture
export async function rainTiles(rain, base) {
  const angle = Number(rain.angle ?? 12), density = Number(rain.density ?? 900), opacity = Number(rain.opacity ?? 0.35)
  const tint = rain.tint ?? [200, 215, 235]
  const a = (angle * Math.PI) / 180
  const far = { angle, count: density, len: 22, width: 0.6, opacity: opacity * 0.6, tint, seed: 7 }
  const near = { angle, count: Math.round(density * 0.35), len: 42, width: 0.9, opacity, tint, seed: 19 }
  await sheet(`${base}-far.png`, far)
  await sheet(`${base}-near.png`, near)
  return [
    { file: `${base}-far.png`, vx: Math.sin(a) * 900, vy: Math.cos(a) * 900 },
    { file: `${base}-near.png`, vx: Math.sin(a) * 1500, vy: Math.cos(a) * 1500 },
  ]
}
