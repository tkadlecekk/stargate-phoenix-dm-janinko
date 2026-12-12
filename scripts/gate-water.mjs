// The event horizon moving like a standing pool of water, for every open gate in the intro.
//
// A gate shot carries `water` in intro/timeline.json and two pictures next to its image:
//   <image>-water.png     the horizon's surface (rgb) and where it is seen (alpha: not under the
//                         ring, not over the subject), cropped to the horizon's box
//   <image>-water-bg.png  the scene behind the gate in the same box (the horizon is translucent)
//   water = { x, y, cx, cy, r, opacity }: the box's corner in the picture, the horizon's centre in
//           the box and its radius, and how opaque the surface is over the scene behind it
// waterFrames() renders the moving surface into a PNG sequence that the renderer lays over the
// picture (under the subject, before the camera move).
//
// The motion: the surface is sampled through a displacement made of a few slow travelling waves
// plus gentle rings running out from the centre, and the light on it rises on the wave crests -
// a pool seen face-on, not a whirlpool. Small amplitudes: it shimmers, it does not churn.
import sharp from "sharp"
import fs from "node:fs"
import path from "node:path"

const WAVES = [
  // [kx, ky] in cycles across the horizon's radius, speed (cycles/s), amplitude (fraction of r), phase
  [[1.3, 0.4], 0.32, 0.010, 0.0],
  [[-0.5, 1.6], 0.27, 0.008, 1.7],
  [[2.6, -1.9], 0.45, 0.005, 4.1],
  [[-3.1, -2.4], 0.52, 0.004, 2.6],
]
const RING = { k: 3.2, speed: 0.35, amp: 0.006 } // rings outwards from the centre

export async function waterFrames(stem, water, frames, fps, dir) {
  const surf = await sharp(`${stem}-water.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const bg = await sharp(`${stem}-water-bg.png`).removeAlpha().raw().toBuffer()
  const { width: w, height: h } = surf.info, S = surf.data
  const { cx, cy, r, opacity: op } = water
  fs.mkdirSync(dir, { recursive: true })
  const out = Buffer.alloc(w * h * 4)
  const TAU = 2 * Math.PI
  const scr = (b, v) => 255 - ((255 - b) * (255 - v)) / 255
  const at = (x, y, k) => {
    // bilinear sample of the surface, clamped inside the box
    x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y))
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * w + x0) * 4 + k
    return S[i] * (1 - fx) * (1 - fy) + S[i + 4] * fx * (1 - fy) + S[i + w * 4] * (1 - fx) * fy + S[i + w * 4 + 4] * fx * fy
  }
  for (let f = 0; f < frames; f++) {
    const t = f / fps
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x, a = S[p * 4 + 3]
        if (!a) { out[p * 4 + 3] = 0; continue }
        const u = (x - cx) / r, v = (y - cy) / r, d = Math.hypot(u, v)
        let dx = 0, dy = 0, crest = 0
        for (const [[kx, ky], sp, amp, ph] of WAVES) {
          const k = Math.hypot(kx, ky), arg = TAU * (kx * u + ky * v - sp * t) + ph
          const sn = Math.sin(arg)
          // displacement along the wave's direction (a surface wave tilts the surface that way)
          dx += amp * sn * (kx / k); dy += amp * sn * (ky / k)
          crest += Math.cos(arg) * amp
        }
        const ra = TAU * (RING.k * d - RING.speed * t), rs = Math.sin(ra) * RING.amp * Math.min(1, d * 4)
        if (d > 1e-4) { dx += (rs * u) / d; dy += (rs * v) / d }
        crest += Math.cos(ra) * RING.amp
        // the surface stays still at the stone (its edge is held by the ring)
        const hold = Math.min(1, Math.max(0, (1 - d) / 0.06))
        const sx = x + dx * r * hold, sy = y + dy * r * hold
        const lift = 1 + 9 * crest * hold // brighter on the crests, darker in the troughs
        for (let k = 0; k < 3; k++) {
          const m = Math.min(255, at(sx, sy, k) * lift), b = bg[p * 3 + k]
          out[p * 4 + k] = Math.round(Math.min(255, op * m + (1 - op) * scr(b, m * 0.7)))
        }
        out[p * 4 + 3] = a
      }
    await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 1 }).toFile(path.join(dir, `${String(f).padStart(4, "0")}.png`))
  }
}
