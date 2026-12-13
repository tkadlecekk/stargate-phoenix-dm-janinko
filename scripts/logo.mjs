// The campaign logo (intro/logo.png): the closing picture's emblem on a transparent ground - the
// reference gate (design/gate/reference.png) with the luminous horizon inside it, and the phoenix
// (design/gate/title-phoenix.png) in front, laid out as in the closing picture. Used in the video's
// corner, the opening ident and the site's headers.
//   node scripts/logo.mjs
import sharp from "sharp"
const ROOT = new URL("..", import.meta.url).pathname
const K = 1.6, W = Math.round(1600 * K), H = Math.round(900 * K)
const CX = 802, CY = 402, R = 236, RIN = R * (806 / 1084) // as in scripts/end-gate.mjs (before the raise)
const ringPx = Math.round(2200 * (R / 1094) * K)
const ring = await sharp(ROOT + "design/gate/reference.png").resize(ringPx, ringPx).png().toBuffer()
// the horizon: the same luminous disc as the closing picture's water, inside the ring
const disc = await sharp(ROOT + ".work/vx/d10-3.webp").trim({ background: "#000000", threshold: 30 }).resize(Math.round(2 * RIN * K + 6), Math.round(2 * RIN * K + 6), { fit: "cover" }).png().toBuffer()
const dm = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(2 * RIN * K + 6)}" height="${Math.round(2 * RIN * K + 6)}"><circle cx="50%" cy="50%" r="${RIN * K + 1}" fill="#fff"/></svg>`)
const horizon = await sharp(disc).composite([{ input: dm, blend: "dest-in" }]).png().toBuffer()
const phoenix = await sharp(ROOT + "design/gate/title-phoenix.png").resize(W, H).png().toBuffer()
const full = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    { input: horizon, left: Math.round(CX * K - RIN * K - 3), top: Math.round(CY * K - RIN * K - 3) },
    { input: ring, left: Math.round(CX * K - ringPx / 2), top: Math.round(CY * K - ringPx / 2) },
    { input: phoenix, left: 0, top: 0 },
  ]).png().toBuffer()
const out = await sharp(full).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 4 }).extend({ top: 6, bottom: 6, left: 6, right: 6, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
await sharp(out).toFile(ROOT + "intro/logo.png")
const m = await sharp(out).metadata()
console.log(`intro/logo.png ${m.width}x${m.height}`)
