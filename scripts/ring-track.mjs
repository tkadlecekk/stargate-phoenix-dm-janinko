// Cut the glyph track (annulus) out of the opening picture as a square RGBA layer centred on the
// ring centre, with the chevron tips patched by the neighbouring stretch of the track, so the
// renderer can rotate it.
import { createRequire } from "node:module"
const sharp = createRequire(import.meta.url)("sharp")
const ROOT = new URL("..", import.meta.url).pathname
const SRC = ROOT + "sessions/art/intro-ring.webp"
const OUT = ROOT + "sessions/art/intro-ring-track.png"
const CX = 1212, CY = 1067 // ring centre (fitted on the inner edge: 1212.4, 1067.0; rms 1.2 px)
const R0 = 841, R1 = 958 // inner rim edge … groove under the outer ring
const CHEVRONS = [-15.8, -56.05, -84.75] // clock angles of the chevrons whose tips reach the track (picture turned by -16 degrees)
const TIP_R = 925, TIP_HALF = 4.5, SHIFT = 6 // patch r ≥ TIP_R within ±TIP_HALF° from θ+SHIFT°
const S = 2 * (R1 + 4)
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width, H = info.height
const out = Buffer.alloc(S * S * 4)
const px = (x, y) => {
  const xi = Math.round(x), yi = Math.round(y)
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return null
  const i = (yi * W + xi) * 3
  return [data[i], data[i + 1], data[i + 2]]
}
let missing = 0
for (let j = 0; j < S; j++)
  for (let i = 0; i < S; i++) {
    const dx = i - S / 2, dy = j - S / 2
    const r = Math.hypot(dx, dy)
    if (r < R0 - 1.5 || r > R1 + 1.5) continue
    let a = (Math.atan2(dx, -dy) * 180) / Math.PI // clock angle
    let sx = CX + dx, sy = CY + dy
    if (r >= TIP_R && CHEVRONS.some((c) => Math.abs(a - c) <= TIP_HALF)) {
      const t = ((a + SHIFT) * Math.PI) / 180
      sx = CX + r * Math.sin(t)
      sy = CY - r * Math.cos(t)
    }
    const c = px(sx, sy)
    if (!c) { missing++; continue }
    const alpha = Math.max(0, Math.min(1, Math.min(r - (R0 - 1.5), R1 + 1.5 - r) / 1.5))
    const o = (j * S + i) * 4
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = Math.round(alpha * 255)
  }
await sharp(out, { raw: { width: S, height: S, channels: 4 } }).png().toFile(OUT)
console.log(`track layer ${S}x${S}, overlay at ${CX - S / 2},${CY - S / 2}; pixels outside the picture: ${missing}`)
