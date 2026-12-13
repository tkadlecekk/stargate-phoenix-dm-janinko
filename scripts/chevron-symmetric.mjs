// Makes the opening's chevron layers exactly symmetric about the chevron's own axis: the painted
// chevron sat crooked (its right side sunk deeper into the ring than its left). Every layer
// (bed, plate, lock, lamp, lights) gets its left half mirrored onto its right, about the radial line
// through the ring centre at the chevron's angle (found as the turn where the halves match best).
//   node scripts/chevron-symmetric.mjs        (rewrites sessions/art/intro-ring-chevron*.png)
import sharp from "sharp"
const ART = new URL("../sessions/art/", import.meta.url).pathname
const CX = 1212.4, CY = 1067, C = -56.05, X0 = 215, Y0 = 330 // as ring-chevron.mjs
const NAMES = ["bed", "plate", "", "lamp", "lights"].map((n) => `intro-ring-chevron${n ? "-" + n : ""}.png`)
const L = await Promise.all(NAMES.map((n) => sharp(ART + n).ensureAlpha().raw().toBuffer({ resolveWithObject: true })))
const BW = L[0].info.width, BH = L[0].info.height
const at = (buf, x, y, k) => {
  if (x < 0 || y < 0 || x >= BW - 1 || y >= BH - 1) return 0
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * BW + x0) * 4 + k
  return buf[q] * (1 - fx) * (1 - fy) + buf[q + 4] * fx * (1 - fy) + buf[q + BW * 4] * (1 - fx) * fy + buf[q + BW * 4 + 4] * fx * fy
}
const mirror = (x, y, a) => {
  // reflect the picture point (x, y) across the radial line at clock angle a
  const nx = Math.cos(a), ny = Math.sin(a), d = (x - CX) * nx + (y - CY) * ny
  return [x - 2 * d * nx, y - 2 * d * ny, d]
}
// the axis: the lock's alpha matched against its mirror
const lock = L[2].data
let AX = 0, best = Infinity
for (let ax = -3; ax <= 3; ax += 0.02) {
  const a = ((C + ax) * Math.PI) / 180
  let e = 0
  for (let y = 0; y < BH; y += 2) for (let x = 0; x < BW; x += 2) {
    const [mx, my] = mirror(X0 + x, Y0 + y, a)
    e += Math.abs(at(lock, x, y, 3) - at(lock, mx - X0, my - Y0, 3))
  }
  if (e < best) { best = e; AX = ax }
}
const a = ((C + AX) * Math.PI) / 180
for (let li = 0; li < L.length; li++) {
  const src = L[li].data, out = Buffer.from(src)
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const [mx, my, d] = mirror(X0 + x, Y0 + y, a)
    if (d <= 0) continue // the left half (counter-clockwise of the axis) stays
    const q = (y * BW + x) * 4
    for (let k = 0; k < 4; k++) out[q + k] = Math.round(at(src, mx - X0, my - Y0, k))
  }
  await sharp(out, { raw: { width: BW, height: BH, channels: 4 } }).png().toFile(ART + NAMES[li] + ".tmp.png")
  const fs = await import("node:fs"); fs.renameSync(ART + NAMES[li] + ".tmp.png", ART + NAMES[li])
}
console.log(`chevron axis ${AX.toFixed(2)} deg off ${C}; ${NAMES.length} layers made symmetric`)
