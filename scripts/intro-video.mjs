#!/usr/bin/env node
// Opening title sequence video ("úvodní znělka") of the campaign, shown on the home page.
// Everything about its timing lives in intro/timeline.json, so cuts can be moved against the music:
//
//   npm run intro                    final render → sessions/art/intro.mp4 + intro.jpg (poster)
//   npm run intro -- --fast --debug  quick preview → local/intro-preview.mp4, with the running time
//                                    and the shot number burned into the picture
//   npm run intro -- --out file.mp4  write elsewhere (the site's video is left alone)
//
// intro/timeline.json:
//   audio, audioStart   soundtrack and where in it to start (seconds); faded out at the end.
//                       Only music the group may publish goes into the site's video.
//   fps                 frame rate; pick one where the important cuts fall on whole frames
//                       (40 fps = 25 ms steps)
//   fade                length of a cross-fade (seconds)
//   end                 total length of the video (seconds)
//   titles              { name: small title shown below that character's name, e.g. "Jaffa" }
//   logo                { image, corner "tr"|"tl", height (share of the frame width), margin,
//                         opacity }: campaign logo in a corner from the first shot to the title
//   prefix              a finished clip played before the intro (e.g. intro/prefix.mp4); its
//                       sound is brought to the loudness of the soundtrack. Shot times stay
//                       relative to the intro itself.
//   prefixGap           seconds of black and silence between the prefix and the intro
//   shots[]             in order; each one runs from its `at` until the next shot's `at`:
//     at                start time in the video (seconds) — move this to move a cut
//     in                "cut" (hard cut at `at`) or "fade" (cross-fade that finishes at `at`)
//     kind              "buildup" (camera glides over a picture drawn for this shot, out of
//                       darkness; fadeIn = seconds out of darkness, pan = { from, bend, to } view
//                       centre as [x, y] fractions of the picture along a gentle curve, or
//                       pan = { arc: { centre, radius, from, to } } along a circle (see glide),
//                       optionally plus pan.shift = { from, to } (a straight move added to it),
//                       dial = { image, x, y, speed, stop, restart }: a turning layer (the gate's
//                       symbol track); stop = { at, ease } brakes to a halt by `at` over `ease` s,
//                       restart = { at, ease, speed } speeds up again to `speed` (degrees/s),
//                       over = a picture-sized still layer laid over the turning track,
//                       chevron = { x, y, bed, plate, image, lamp, outward, open, light }: layers in
//                       one box at x, y: bed (under the chevron), plate (fixed), image (the lock, lifted along
//                       outward [dx, dy] by open = { at, up, hold, down, dist } and dropped back),
//                       lamp (on the plate, lit by light = { at, fade, off? }); open.inner = px the plate sinks
//                       inwards meanwhile; lights = { image, on, off, fade }: the lock's own lamps,
//                       riding with it, lit from `on` (to `off`, if given),
//                       zoomFrom/zoomTo = zoom at start/end (1 = whole picture),
//                       wordmark = { title, sub, from, fade, x, y, scale }: TV-style
//                       "… presents" ident (emblem + STARGATE / PHOENIX + PRESENTS) centred at
//                       x, y (fractions of the frame), all of it appearing at `from` over `fade` s),
//                       "shot" (a picture with slow camera motion) or "title" (closing title:
//                       image = background with a slow push-in (pan/zoomFrom/zoomTo as above),
//                       title = text in bronze capitals, titleY = its height as a fraction of the
//                       frame, titleSize = font size, titleAfter/titleFade = when and how fast it
//                       appears, flash = seconds of a white flash fading out at the start)
//                       A "shot" without a name (e.g. the whole team) has no name bar.
//                       Any "shot" or "title" can have flash = seconds of a flash fading out on its
//                       cut, in the colour flashColor (top level), flashDelay = start it this many
//                       seconds after the cut (the cut itself does not move).
//     image             picture in sessions/art/ (buildup and shot)
//     name              character name shown on the shot (shot); the side alternates per character
//     label             text shown instead of the name, e.g. with a title ("Dr. Owen Hale")
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { waterFrames } from "./gate-water.mjs"
import { ambientFrames } from "./ambient.mjs"
import { rainTiles } from "./rain.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const ART = path.join(ROOT, "sessions", "art")
const TIMELINE = path.join(ROOT, "intro", "timeline.json")
// static weights cut from Oxanium (SIL OFL, scripts/fonts/OFL.txt); a variable font renders thin in ffmpeg
const BOLD = path.join(ROOT, "scripts", "fonts", "Oxanium-Bold.ttf")
const MEDIUM = path.join(ROOT, "scripts", "fonts", "Oxanium-Medium.ttf")
const W = 1280
const H = 720

const die = (m) => {
  console.error(`✖ ${m}`)
  process.exit(1)
}
const argv = process.argv.slice(2)
const flag = (f) => argv.includes(f)
const valueOf = (f) => {
  const i = argv.indexOf(f)
  return i >= 0 ? argv[i + 1] : undefined
}
const fast = flag("--fast")
const debug = flag("--debug")
const outFile = valueOf("--out")
  ? path.resolve(valueOf("--out"))
  : fast || debug
    ? path.join(ROOT, "local", "intro-preview.mp4")
    : path.join(ART, "intro.mp4")

// ── timeline ────────────────────────────────────────────────────────────────
const tl = JSON.parse(fs.readFileSync(TIMELINE, "utf8"))
// --until S: only the first S seconds, without the prefix clip (a short test, e.g. of the memory use)
if (valueOf("--until")) {
  const u = Number(valueOf("--until"))
  tl.end = Math.min(Number(tl.end), u)
  tl.shots = (tl.shots ?? []).filter((x) => Number(x.at) < u)
  if (Array.isArray(tl.titles)) tl.titles = tl.titles.filter((x) => Number(x.at ?? x.start ?? 0) < u)
  delete tl.prefix
}
// --only N: just shot N (1-based, as numbered in the timeline), alone from 0 s - a quick look at one scene
if (valueOf("--only")) {
  const i = Number(valueOf("--only")) - 1, all = tl.shots ?? []
  if (!all[i]) die(`--only ${valueOf("--only")}: no such shot`)
  const len = (i + 1 < all.length ? Number(all[i + 1].at) : Number(tl.end)) - Number(all[i].at)
  tl.shots = [{ ...all[i], at: 0, in: "cut" }]
  tl.end = len
  if (Array.isArray(tl.titles)) tl.titles = []
  delete tl.prefix
  delete tl.audio
}
const shots = tl.shots ?? []
const FADE = Number(tl.fade ?? 0.4)
const FPS = Number(tl.fps ?? 30)
for (const s of shots) {
  const f = Number(s.at) * FPS
  if (Math.abs(f - Math.round(f)) > 1e-6) console.warn(`  ! shot at ${s.at} s falls between frames at ${FPS} fps; it will be ${(Math.round(f) / FPS).toFixed(3)} s`)
}
const END = Number(tl.end)
if (!shots.length) die("intro/timeline.json has no shots.")
if (!(END > 0)) die("intro/timeline.json needs `end` (total length in seconds).")
shots.forEach((s, i) => {
  if (!["buildup", "shot", "title"].includes(s.kind)) die(`shot ${i + 1}: unknown kind "${s.kind}"`)
  if (s.kind !== "title" && !fs.existsSync(path.join(ART, s.image ?? ""))) die(`shot ${i + 1}: missing picture sessions/art/${s.image}`)
  const next = i + 1 < shots.length ? Number(shots[i + 1].at) : END
  if (!(Number(s.at) < next)) die(`shot ${i + 1}: "at" ${s.at} must be before the next shot (${next})`)
  if (i === 0 && Number(s.at) !== 0) die("the first shot must start at 0")
})
const audio = tl.audio ? path.join(ROOT, tl.audio) : null
if (audio && !fs.existsSync(audio)) die(`Audio file not found: ${tl.audio}`)

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sg-intro-"))
const txt = (name, value) => {
  // drawtext reads text from files, so names like Ala'rak need no escaping
  const f = path.join(tmp, name)
  fs.writeFileSync(f, value)
  return f.replace(/\\/g, "/").replace(/:/g, "\\:")
}
const bold = BOLD.replace(/:/g, "\\:")
const medium = MEDIUM.replace(/:/g, "\\:")
// the gate ring of the site's icon, without its square background, for the wordmark
const ringPng = path.join(tmp, "ring.png")
await sharp(Buffer.from(fs.readFileSync(path.join(ROOT, "design", "icon.svg"), "utf8").replace(/<rect[^>]*\/>/, "")), { density: 600 })
  .resize(84, 84)
  .png()
  .toFile(ringPng)
// wordmark as one transparent picture: ring icon, then the title in widely spaced bronze capitals
// (engraved look: dark outline, highlight and shadow) over a spaced subtitle
const spaced = (t) => String(t).toUpperCase().split(" ").map((w) => w.split("").join(" ")).join("   ")
// big closing title in the same bronze capitals, as one transparent picture
async function titlePng(text, i, size = 68) {
  const raw = path.join(tmp, `tt${i}-raw.png`)
  const out = path.join(tmp, `tt${i}.png`)
  const ttl = txt(`tt${i}.txt`, spaced(text))
  const t = `fontfile='${bold}':textfile='${ttl}':fontsize=${size}:x=60:y=60`
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=black@0.0:s=2600x320,format=rgba",
    "-filter_complex",
    // warm glow behind the letters, then shadow, bronze body with dark rim, and a top highlight
    `split[a][b];[a]drawtext=${t}:fontcolor=0xffb347,gblur=sigma=14,colorchannelmixer=aa=0.9[glow];` +
      `[b]drawtext=${t}:fontcolor=black@0.75:shadowx=0:shadowy=7:shadowcolor=black@0.7,` +
      `drawtext=${t}:fontcolor=0xe7b765:borderw=3:bordercolor=0x3b2610,` +
      `drawtext=${t}:fontcolor=0xffe2a8@0.55:y=58[txt];[glow][txt]overlay=0:0:format=auto`,
    "-frames:v", "1", raw,
  ])
  await sharp(raw).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toFile(out)
  return out
}
// "… presents" ident as one transparent picture, drawn at 2× and scaled down for crisp edges:
// the campaign logo (phoenix in front of the gate) beside two stacked lines — STARGATE in
// bronze, PHOENIX in fiery orange-gold with a glow — and a small teal PRESENTS between hairlines
async function textMask(text, size, font) {
  // white text on black, cropped to the letters; used as the alpha of a gradient fill
  const f = path.join(tmp, `mask-${Math.random().toString(36).slice(2)}.png`)
  const t = txt(`${path.basename(f)}.txt`, text)
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", `color=c=black:s=${Math.ceil(size * text.length * 0.9 + 200)}x${Math.ceil(size * 1.8)}`,
    "-vf", `drawtext=fontfile='${font}':textfile='${t}':fontsize=${size}:fontcolor=white:x=40:y=${Math.round(size * 0.3)}`,
    "-frames:v", "1", f,
  ])
  const cropped = await sharp(f).trim({ background: "#000", threshold: 8 }).png().toBuffer()
  return sharp(cropped).extractChannel(0).raw().toBuffer({ resolveWithObject: true })
}
async function filled(mask, stops, glow) {
  // gradient (top → bottom) shown through the text mask, with a dark rim and an optional glow
  const { width: w, height: h } = mask.info
  const P = 40 // room for rim and glow
  const grad = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">` +
      stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("") +
      `</linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`,
  )
  // (sharp applies removeAlpha at the end of a pipeline, so flatten the gradient to RGB first)
  const rgb = await sharp(grad).removeAlpha().png().toBuffer()
  const body = await sharp(rgb).joinChannel(mask.data, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer()
  const padded = (b) => sharp(b).extend({ top: P, bottom: P, left: P, right: P, background: { r: 0, g: 0, b: 0, alpha: 0 } })
  const alpha = await sharp(mask.data, { raw: { width: w, height: h, channels: 1 } }).extend({ top: P, bottom: P, left: P, right: P, background: "#000000" })
  const solid = async (rgb, sigma, gain) => {
    const a = await alpha.clone().blur(sigma).linear(gain, 0).raw().toBuffer()
    return sharp({ create: { width: w + 2 * P, height: h + 2 * P, channels: 3, background: rgb } })
      .joinChannel(a, { raw: { width: w + 2 * P, height: h + 2 * P, channels: 1 } })
      .png()
      .toBuffer()
  }
  const layers = []
  if (glow) layers.push({ input: await solid(glow, 16, 0.75) })
  layers.push({ input: await solid({ r: 20, g: 10, b: 2 }, 2.2, 3.5) }) // dark rim
  layers.push({ input: await padded(body).png().toBuffer() })
  const out = await sharp({ create: { width: w + 2 * P, height: h + 2 * P, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers)
    .png()
    .toBuffer()
  return { buf: out, w: w + 2 * P, h: h + 2 * P, P }
}
async function wordmarkPng(wm, i) {
  const out = path.join(tmp, `wm${i}.png`)
  const words = String(wm.title ?? "STARGATE PHOENIX").toUpperCase().split(/\s+/)
  const top = await filled(await textMask(spaced(words[0]), 122, bold), [[0, "#fff1c9"], [0.45, "#e8b25e"], [1, "#7a4a18"]])
  const bottom = await filled(
    await textMask(spaced(words.slice(1).join(" ") || ""), 122, bold),
    [[0, "#ffe9a3"], [0.5, "#ff9a2e"], [1, "#c2410c"]],
    { r: 255, g: 120, b: 30 },
  )
  const sub = await filled(await textMask(spaced(wm.sub ?? "PRESENTS"), 36, medium), [[0, "#bff6ff"], [1, "#4fd9e3"]], { r: 40, g: 200, b: 220 })
  // emblem: the campaign logo (phoenix in front of the gate), as tall as the two lines of text
  const E = Number(wm.logoHeight ?? 340)
  const emblem = await sharp(path.join(ROOT, wm.logo ?? tl.logo?.image ?? "intro/logo.png")).resize({ height: E }).png().toBuffer()
  const EW = (await sharp(emblem).metadata()).width
  // layout (2× scale): logo | stacked lines; PRESENTS centred under the lines between hairlines
  const gap = 34
  const textW = Math.max(top.w, bottom.w) - 2 * top.P
  const lineGap = -2 * top.P + 30
  const textH = top.h + bottom.h + lineGap
  const blockH = Math.max(E, textH)
  const tx = EW + gap
  const ty = (blockH - textH) / 2
  const subY = ty + textH - top.P + 18
  const Wc = tx + textW + 2 * top.P
  const Hc = subY + sub.h
  const lineY = subY + sub.h / 2
  const lineLen = (textW - (sub.w - 2 * sub.P)) / 2 - 28
  const hair = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Wc}" height="${Hc}">` +
      `<defs><linearGradient id="l" x1="0" x2="1"><stop offset="0" stop-color="#4fd9e3" stop-opacity="0"/><stop offset="1" stop-color="#4fd9e3"/></linearGradient>` +
      `<linearGradient id="r" x1="0" x2="1"><stop offset="0" stop-color="#4fd9e3"/><stop offset="1" stop-color="#4fd9e3" stop-opacity="0"/></linearGradient></defs>` +
      `<rect x="${tx + top.P}" y="${lineY - 1.5}" width="${Math.max(0, lineLen)}" height="3" fill="url(#l)"/>` +
      `<rect x="${tx + top.P + textW - Math.max(0, lineLen)}" y="${lineY - 1.5}" width="${Math.max(0, lineLen)}" height="3" fill="url(#r)"/></svg>`,
  )
  const center = (o) => Math.round(tx + top.P + (textW - (o.w - 2 * o.P)) / 2 - o.P)
  await sharp({ create: { width: Math.ceil(Wc), height: Math.ceil(Hc), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: emblem, left: 0, top: Math.round((blockH - E) / 2) },
      { input: top.buf, left: center(top), top: Math.round(ty) },
      { input: bottom.buf, left: center(bottom), top: Math.round(ty + top.h + lineGap) },
      { input: hair, left: 0, top: 0 },
      { input: sub.buf, left: center(sub), top: Math.round(subY) },
    ])
    .png()
    .toFile(out + ".2x.png")
  const scale = Number(wm.scale ?? 0.4) // 2× drawing → size in the video
  const meta = await sharp(out + ".2x.png").metadata()
  await sharp(out + ".2x.png").resize(Math.round(meta.width * scale)).png().toFile(out)
  return out
}

// each clip is shown from `start` (its `at`, minus the fade if it fades in) to the next shot's `at`
const clips = shots.map((s, i) => {
  const at = Number(s.at)
  const until = i + 1 < shots.length ? Number(shots[i + 1].at) : END
  const fadesIn = i > 0 && (s.in ?? "fade") === "fade"
  // every clip starts and ends on absolute frames of the timeline, so frame rounding never adds
  // up across many hard cuts (it used to: each cut drifted later by up to half a frame)
  const startF = Math.round((fadesIn ? at - FADE : at) * FPS)
  const frames = Math.round(until * FPS) - startF
  return { ...s, at, until, fadesIn, start: startF / FPS, frames, dur: frames / FPS }
})

// name side alternates per character, in order of first appearance
const sides = new Map()
for (const c of clips) if (c.kind === "shot" && c.name && !sides.has(c.name)) sides.set(c.name, sides.size % 2 === 0)

// filter chain that turns a still picture into a moving camera shot
function glide(c, frames, extra = null) {
  // camera glides over a picture drawn for this shot, along a gentle curve (quadratic Bézier:
  // from → towards bend → to; points are the view centre as fractions of the picture) while
  // zooming from zoomFrom to zoomTo. Rendered with ffmpeg's perspective filter, which samples
  // at sub-pixel positions, so the motion is smooth (zoompan rounds to whole pixels and judders).
  const pan = c.pan ?? {}
  const [x0, y0] = pan.from ?? [0.5, 0.5]
  const [x1, y1] = pan.to ?? [0.5, 0.5]
  const [bx, by] = pan.bend ?? [(x0 + x1) / 2, (y0 + y1) / 2]
  const zFrom = Number(c.zoomFrom ?? 1.3)
  const zTo = Number(c.zoomTo ?? 1.2)
  // 0 → 1 over the shot, steady speed; the perspective filter counts input frames from 1
  const k = `min(1,max(0,in-1)/${Math.max(1, frames - 1)})`
  const bez = (a, b, m) => `((1-${k})*(1-${k})*${a}+2*(1-${k})*${k}*${m}+${k}*${k}*${b})`
  const z = `(${zFrom}+(${zTo}-${zFrom})*${k})`
  let cx = bez(x0, x1, bx)
  let cy = bez(y0, y1, by)
  if (pan.arc) {
    // along a circle instead (the camera follows the arc of the gate): centre and radius as
    // fractions of the picture (radius [x of the width, y of the height]); angles in degrees on
    // a clock face, clockwise from 12 o'clock (10 o'clock = -60, 11 o'clock = -30), at even speed
    const { centre: [ax, ay], radius: [rx, ry], from: a0, to: a1 } = pan.arc
    const a = `((${a0})+((${a1})-(${a0}))*${k})*PI/180`
    cx = `(${ax}+${rx}*sin(${a}))`
    cy = `(${ay}-${ry}*cos(${a}))`
  }
  if (pan.shift) {
    // plus a straight sideways/vertical move, from shift.from to shift.to (fractions of the picture)
    const [sx0, sy0] = pan.shift.from ?? [0, 0]
    const [sx1, sy1] = pan.shift.to ?? [0, 0]
    cx = `(${cx}+(${sx0})+((${sx1})-(${sx0}))*${k})`
    cy = `(${cy}+(${sy0})+((${sy1})-(${sy0}))*${k})`
  }
  let zz = z
  if (extra) {
    // a layer that also grows by `grow` over the shot about `anchor` (fractions of the picture):
    // the same camera, with the zoom times m and the view centre moved so the anchor stays put
    const [ax, ay] = extra.anchor
    const m = `(1+${Number(extra.grow)}*${k})`
    cx = `(${ax}-(${ax}-(${cx}))/${m})`
    cy = `(${ay}-(${ay}-(${cy}))/${m})`
    zz = `(${z}*${m})`
  }
  const L = `W*(${cx}-0.5/${zz})`
  const R = `W*(${cx}+0.5/${zz})`
  const T = `H*(${cy}-0.5/${zz})`
  const B = `H*(${cy}+0.5/${zz})`
  return (
    `scale=${W * 2}:${H * 2}:flags=lanczos,format=${extra ? "yuva444p" : "yuv444p"},` +
    `perspective=x0='${L}':y0='${T}':x1='${R}':y1='${T}':x2='${L}':y2='${B}':x3='${R}':y3='${B}':interpolation=cubic:eval=frame,` +
    `scale=${W}:${H}:flags=lanczos,`
  )
}

// flash = seconds of a flash in the wormhole colour (tl.flashColor) that fades out, starting
// flashDelay seconds into the shot (0 = on the cut); the picture underneath does not move
function flashOver(inLbl, outLbl, c) {
  const d = Number(c.flash)
  const delay = Number(c.flashDelay ?? 0)
  return (
    `color=c=${tl.flashColor ?? "white"}:s=${W}x${H}:r=${FPS}:d=${d},format=rgba,fade=t=out:st=0:d=${d}:alpha=1,` +
    `setpts=PTS-STARTPTS+${delay}/TB[${outLbl}fl];` +
    `[${inLbl}][${outLbl}fl]overlay=eof_action=pass,format=yuv420p,settb=1/${FPS}[${outLbl}]`
  )
}

const inputs = []
const chains = []
const ringInputs = []
const extraInputs = []
// water = { x, y, cx, cy, r, opacity } (scripts/gate-water.mjs): the gate's event horizon moves like
// a pool of water - a PNG sequence rendered here, laid over the picture under the subject
const waterJobs = []
// ambient = [{ kind, poly, ... }] (scripts/ambient.mjs): clouds, mist, waterfalls and water in the
// surroundings move a little - a PNG sequence laid over the plate (not on a flickering shot, whose
// plate is itself animated)
const ambientJobs = []
const ambientIn = (c, i, plate) => {
  // the gate (if the shot has one) is never moved, and the sky is continued behind it and the subject
  const circles = c.water ? [[c.water.x + c.water.cx, c.water.y + c.water.cy, (c.water.r * 1084) / 806 + 10]] : []
  const subj = path.join(ART, c.image.replace(/\.[^.]+$/, "") + "-mask.png")
  const opts = { circles, subject: c.parallax && fs.existsSync(subj) ? subj : undefined }
  ambientJobs.push({ i, job: () => ambientFrames(path.join(ART, plate), c.ambient, c.frames + 2, FPS, path.join(ROOT, ".work", "cache", "ambient"), opts) })
  return `[AIN:${i}]format=rgba[a${i}];`
}
const waterIn = (c, i, stem) => {
  const dir = path.join(tmp, `water${i}`)
  waterJobs.push({ i, dir, job: () => waterFrames(path.join(ART, stem), c.water, c.frames + 2, FPS, dir) })
  return `[WIN:${i}]format=rgba[w${i}];`
}
// the dial's angle in degrees at time t: constant speed, optionally braking to a halt and later
// speeding up again (see the header)
function dialAngle(d) {
  // from: the angle at the shot's start (so a slower dial can still halt where it did)
  return `(${Number(d.from ?? 0)})+(${dialTravel(d)})`
}
function dialTravel(d) {
  const v0 = Number(d.speed)
  if (!d.stop) return `${v0}*t`
  const t2 = Number(d.stop.at), D = Number(d.stop.ease), t1 = t2 - D
  const S = v0 * (t1 + D / 2)
  let rest = `${S}`
  if (d.restart) {
    const t4 = Number(d.restart.at), A = Number(d.restart.ease), v1 = Number(d.restart.speed)
    rest = `if(lt(t,${t4}),${S},if(lt(t,${t4 + A}),${S}+${v1}*(t-${t4})*(t-${t4})/${2 * A},${S + (v1 * A) / 2}+${v1}*(t-${t4 + A})))`
  }
  return `if(lt(t,${t1}),${v0}*t,if(lt(t,${t2}),${v0 * t1}+${v0}*((t-${t1})-(t-${t1})*(t-${t1})/${2 * D}),${rest}))`
}
// rain = { angle?, density?, opacity?, tint? } (scripts/rain.mjs): sheets of streaks scrolled over
// the finished picture of a shot, in front of everything
for (const [i, c] of clips.entries()) if (c.rain) c.rainSheets = await rainTiles(c.rain, path.join(tmp, `rain${i}`))

clips.forEach((c, i) => {
  const frames = c.frames
  const lbl = `c${i}`
  if (c.kind === "buildup") {
    const fadeIn = Number(c.fadeIn ?? 3.2)
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", (c.dur + 2 / FPS).toFixed(3), "-i", path.join(ART, c.image))
    if (c.wordmark)
      c.icon = {
        from: Number(c.wordmark.from ?? 1.8),
        fd: Number(c.wordmark.fade ?? 1.4),
        // image: a ready full-frame transparent picture (any size of the frame's shape, e.g. the
        // title set in HTML and matted - intro/wordmark.png), laid over the whole frame
        png: c.wordmark.image
          ? sharp(path.join(ROOT, c.wordmark.image)).resize(W, H).png().toFile(path.join(tmp, `wm${i}.png`)).then(() => path.join(tmp, `wm${i}.png`))
          : wordmarkPng(c.wordmark, i),
        // centred on a point given as fractions of the frame (default: the dark inside of the ring)
        x: `W*${c.wordmark.x ?? 0.72}-w/2`,
        y: `H*${c.wordmark.y ?? 0.76}-h/2`,
      }
    // dial: a picture of the gate's symbol track (a square RGBA layer centred on the ring centre)
    // laid over the picture at x, y (pixels of the picture) and turning at `speed` degrees per
    // second (negative = counter-clockwise), like a gate dialling; the camera moves over both
    let src = `[${i}:v]`
    const extra = (tag, image) => {
      extraInputs.push({ tag: `${tag}${i}`, image, dur: c.dur })
      return `[XIN:${tag}${i}]`
    }
    const ch = c.chevron
    if (ch) {
      chains.push(`${extra("bed", ch.bed)}format=rgba[bed${i}];${src}[bed${i}]overlay=x=${Number(ch.x)}:y=${Number(ch.y)}:format=auto[bedded${i}]`)
      src = `[bedded${i}]`
    }
    if (c.dial) {
      chains.push(
        `${extra("dial", c.dial.image)}format=rgba,rotate=a='(${dialAngle(c.dial)})*PI/180':c=none:ow=iw:oh=ih[dial${i}];` +
          `${src}[dial${i}]overlay=x=${Number(c.dial.x)}:y=${Number(c.dial.y)}:format=auto[base${i}]`,
      )
      src = `[base${i}]`
      // over: a still picture-sized layer laid over the turning track (what of the gate's fixed parts
      // reaches into the track: the chevrons' tips)
      if (c.dial.over) {
        chains.push(`${extra("over", c.dial.over)}format=rgba[over${i}];${src}[over${i}]overlay=x=0:y=0:format=auto[overd${i}]`)
        src = `[overd${i}]`
      }
    }
    if (ch) {
      // the chevron's travel, 0 (seated) .. 1 (open): heavy parts - each move gathers speed and
      // eases to a stop (a quintic smootherstep, no jolt at either end), out on unlocking and back in
      // on locking. The layers are laid at a fixed place and shifted inside their own frame by
      // ffmpeg's perspective filter, which samples between pixels: overlay positions are whole
      // pixels of the picture, which the camera blows up ~2.4x, so the parts jumped a pixel at a time
      // (and the last step of a soft landing came late, as a second little jump)
      const o = ch.open
      const a = Number(o.at), b = a + Number(o.up), h = b + Number(o.hold), e = h + Number(o.down)
      const T = `((in-1)/${FPS})` // the layer's frames count from 1, from the shot's start
      const ss = (u) => `(${u}*${u}*${u}*(${u}*(6*${u}-15)+10))`
      const uo = `((${T}-${a})/${o.up})`, uc = `((${T}-${h})/${o.down})`
      const f = `if(lt(${T},${a}),0,if(lt(${T},${b}),${ss(uo)},if(lt(${T},${h}),1,if(lt(${T},${e}),1-${ss(uc)},0))))`
      const [ux, uy] = ch.outward
      // shift a layer by dist px along `outward`, scaled by the travel: the output's corners are
      // taken from the source shifted back
      const shift = (dist) => {
        const dx = `(${ux * dist})*(${f})`, dy = `(${uy * dist})*(${f})`
        return `,format=yuva444p,perspective=x0='-${dx}':y0='-${dy}':x1='W-${dx}':y1='-${dy}':x2='-${dx}':y2='H-${dy}':x3='W-${dx}':y3='H-${dy}':interpolation=cubic:eval=frame`
      }
      const mv = () => `x=${ch.x}:y=${ch.y}`
      // the plate sinks inwards (open.inner px) while the lock lifts outwards (open.dist px)
      let parts = ""
      let cur = src
      if (ch.plate) {
        parts += `${extra("plate", ch.plate)}format=rgba${shift(-Number(o.inner ?? 0))}[plate${i}];${cur}[plate${i}]overlay=${mv()}:format=auto[plated${i}];`
        cur = `[plated${i}]`
      }
      // the lamp, riding with the plate (optionally going out again at light.off)
      const fl = (x) => `fade=t=in:st=${Number(x.on ?? x.at)}:d=${Number(x.fade)}:alpha=1${x.off != null ? `,fade=t=out:st=${Number(x.off)}:d=${Number(x.fade)}:alpha=1` : ""}`
      parts += `${extra("lamp", ch.lamp)}format=rgba,${fl(ch.light)}${shift(-Number(o.inner ?? 0))}[lamp${i}];${cur}[lamp${i}]overlay=${mv()}:format=auto[lamped${i}];`
      cur = `[lamped${i}]`
      parts += `${extra("chev", ch.image)}format=rgba${shift(Number(o.dist))}[chev${i}];${cur}[chev${i}]overlay=${mv()}:format=auto[chevd${i}];`
      cur = `[chevd${i}]`
      if (ch.lights) {
        // the lock's own lamps, riding with it, over the main lamp's glow on the bars
        // images: one layer per lamp rank (outer first), each lit `stagger` s after the one before
        const L = ch.lights
        const imgs = L.images ?? [L.image]
        imgs.forEach((img, k) => {
          const on = Number(L.on) + k * Number(L.stagger ?? 0)
          parts += `${extra(`lights${k}`, img)}format=rgba,${fl({ ...L, on })}${shift(Number(o.dist))}[lights${i}_${k}];` +
            `${cur}[lights${i}_${k}]overlay=${mv()}:format=auto[lightsd${i}_${k}];`
          cur = `[lightsd${i}_${k}]`
        })
      }
      parts += `${cur}null[lit${i}]`
      chains.push(parts)
      src = `[lit${i}]`
    }
    chains.push(
      `${src}${glide(c, frames)}`+
        `format=yuv420p,fade=t=in:st=0:d=${Math.min(fadeIn, c.dur).toFixed(2)},trim=end_frame=${frames},setpts=PTS-STARTPTS,settb=1/${FPS}[${c.icon ? `${lbl}pre` : lbl}]`,
    )
  } else if (c.kind === "shot") {
    // slow push-in with a slight sideways drift, alternating direction (smooth, sub-pixel)
    const d = i % 2 ? -1 : 1
    // the top edge of the picture stays in frame (heads are not cut); the zoom crops the bottom
    const z0 = 1.03
    const z1 = 1.03 + 0.035 * c.dur
    const move = { zoomFrom: z0, zoomTo: z1, pan: { from: [0.5 - 0.012 * d, 0.5 / z0], to: [0.5 + 0.012 * d, 0.5 / z1] }, ...c }
    let draw = ""
    if (c.name) {
      const left = sides.get(c.name)
      // name tag, no panel: the big name just above a small spaced orange title, the two as one block
      // centred on the height of a slanted orange slash beside them; a soft dark shadow keeps both readable on any picture. It is there
      // from the first frame of the shot (it lands with the hard cut to a new character).
      const name = txt(`n${i}.txt`, String(c.label ?? c.name).toUpperCase())
      const title = (tl.titles ?? {})[c.name]
      const shade = `shadowcolor=black@0.75:shadowx=2:shadowy=2:borderw=2:bordercolor=black@0.3`
      const ink = (x) => (left ? String(x) : `w-tw-${x}`)
      draw =
        `,drawtext=fontfile='${bold}':text='/':fontsize=118:fontcolor=0xff8a2a:${shade}:x=${left ? 52 : "w-tw-52"}:y=h-152` +
        (title
          ? `,drawtext=fontfile='${medium}':textfile='${txt(`t${i}.txt`, String(title).toUpperCase().split("").join("\u2009"))}':fontsize=24:fontcolor=0xff8a2a:${shade}:x=${ink(116)}:y=h-84`
          : "") +
        `,drawtext=fontfile='${bold}':textfile='${name}':fontsize=66:fontcolor=white:${shade}:x=${ink(114)}:y=h-143`
    }
    // parallax = { anchor, grow }: the picture split by scripts/parallax-layers.mjs into its
    // surroundings (<image>-plate.webp) and the subject (<image>-fg.png); the subject grows by
    // `grow` about `anchor` over the shot on top of the camera move, so it stands out a little
    // parallax.near = { anchor, grow }: a nearest plane (<image>-near.png) growing faster still
    // parallax.focus = true: the surroundings go out of focus over the shot (a rack focus onto the
    //   subject), crossfading the plate into <image>-plate-blur.webp
    // flicker = "flicker" (or true) | "pulse" | "lightning": a light in the picture flickers,
    //   pulses slowly, or flashes twice like lightning - the picture blends between
    //   <image>-dim.webp and <image>-lit.webp (scripts/fx-layers.mjs light; for a parallax shot
    //   made from the plate: <image>-plate-dim/-lit.webp)
    // fog = { speed }: a band of mist (<image>-fog.png, fx-layers.mjs fog) drifting sideways at
    //   `speed` px/s of the picture, behind the subject
    const px = c.parallax
    const stem = c.image.replace(/\.[^.]+$/, "")
    const loopIn = (tag, image) => {
      extraInputs.push({ tag: `${tag}${i}`, image, dur: c.dur })
      return `[XIN:${tag}${i}]`
    }
    const lightStem = px ? `${stem}-plate` : stem
    const first = c.flicker ? `${lightStem}-dim.webp` : px ? `${stem}-plate.webp` : c.image
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", (c.dur + 2 / FPS).toFixed(3), "-i", path.join(ART, first))
    let base = `[${i}:v]`
    const pre = []
    if (c.flicker) {
      const a = (c.dur * 0.35).toFixed(3), b = (c.dur * 0.35 + 0.14).toFixed(3)
      const f = {
        pulse: `(0.5-0.5*cos(2*PI*T*0.85))`,
        lightning: `clip(exp(-pow((T-${a})/0.035,2))+0.75*exp(-pow((T-${b})/0.03,2)),0,1)`,
      }[c.flicker] ?? `clip(0.55+0.22*sin(T*19)+0.13*sin(T*37+1.3)+0.1*sin(T*61+2.1),0,1)`
      pre.push(`${base}format=gbrp[${lbl}fa];${loopIn("lit", `${lightStem}-lit.webp`)}format=gbrp[${lbl}fb];[${lbl}fa][${lbl}fb]blend=all_expr='A+(B-A)*${f}'[${lbl}fl]`)
      base = `[${lbl}fl]`
    }
    if (c.ambient && !c.flicker) {
      pre.push(`${ambientIn(c, i, px ? `${stem}-plate.webp` : c.image)}${base}[a${i}]overlay=x=AX${i}X:y=AY${i}Y:format=auto[${lbl}am]`)
      base = `[${lbl}am]`
    }
    if (c.water) {
      pre.push(`${waterIn(c, i, stem)}${base}[w${i}]overlay=x=${Number(c.water.x)}:y=${Number(c.water.y)}:format=auto[${lbl}wt]`)
      base = `[${lbl}wt]`
    }
    if (px?.focus) {
      pre.push(`${base}format=gbrp[${lbl}ra];${loopIn("blur", `${stem}-plate-blur.webp`)}format=gbrp[${lbl}rb];[${lbl}ra][${lbl}rb]blend=all_expr='A+(B-A)*min(1,T/${c.dur})'[${lbl}rf]`)
      base = `[${lbl}rf]`
    }
    if (c.fog) {
      pre.push(`${loopIn("fog", `${stem}-fog.png`)}format=rgba[${lbl}fo];${base}[${lbl}fo]overlay=x='-t*${Number(c.fog.speed ?? 60)}':y=0:format=auto[${lbl}fgd]`)
      base = `[${lbl}fgd]`
    }
    const tail = `format=yuv420p${draw},trim=end_frame=${frames},setpts=PTS-STARTPTS,settb=1/${FPS}[${c.flash ? `${lbl}nf` : lbl}]`
    if (px) {
      let g = `${pre.length ? pre.join(";") + ";" : ""}${base}${glide(move, frames)}format=yuv444p[${lbl}bg];` +
        `${loopIn("fg", `${stem}-fg.png`)}format=rgba,${glide(move, frames, px)}format=yuva444p[${lbl}fg];` +
        `[${lbl}bg][${lbl}fg]overlay=format=auto[${lbl}sub]`
      let cur = `[${lbl}sub]`
      if (px.near) {
        g += `;${loopIn("near", `${stem}-near.png`)}format=rgba,${glide(move, frames, px.near)}format=yuva444p[${lbl}nr];${cur}[${lbl}nr]overlay=format=auto[${lbl}nd]`
        cur = `[${lbl}nd]`
      }
      for (const [k, sh] of (c.rainSheets ?? []).entries()) {
        const vx = (sh.vx * W) / 1600, vy = (sh.vy * H) / 900
        g += `;${loopIn(`rain${k}_`, path.relative(ART, sh.file))}format=rgba,scale=${2 * W}:${2 * H}[${lbl}rn${k}];` +
          `${cur}[${lbl}rn${k}]overlay=x='-${W}+mod(t*${vx.toFixed(2)}+${W * 1000},${W})':y='-${H}+mod(t*${vy.toFixed(2)},${H})':format=auto[${lbl}rd${k}]`
        cur = `[${lbl}rd${k}]`
      }
      chains.push(`${g};${cur}${tail}`)
    } else chains.push(`${pre.length ? pre.join(";") + ";" : ""}${base}${glide(move, frames)}${tail}`)
    if (c.flash) chains.push(flashOver(`${lbl}nf`, lbl, c))
  } else {
    // closing title: picture drawn for it with a slow push-in, and the title in the same bronze
    // capitals as the wordmark, fading in (plain dark background when there is no picture)
    const appear = (c.fadesIn ? FADE : 0) + Number(c.titleAfter ?? 0.4)
    // titleImage: a ready full-frame transparent picture (like wordmark.image) instead of drawn text
    c.icon = c.titleImage
      ? { from: appear, fd: Number(c.titleFade ?? 1.0), png: sharp(path.join(ROOT, c.titleImage)).resize(W, H).png().toFile(path.join(tmp, `title${i}.png`)).then(() => path.join(tmp, `title${i}.png`)), x: "0", y: "0" }
      : { from: appear, fd: Number(c.titleFade ?? 1.0), png: titlePng(c.title ?? "STARGATE PHOENIX", i, Number(c.titleSize ?? 68)), x: "(W-w)/2", y: `H*${c.titleY ?? 0.72}-h/2` }
    if (c.image) inputs.push("-loop", "1", "-framerate", String(FPS), "-t", (c.dur + 2 / FPS).toFixed(3), "-i", path.join(ART, c.image))
    else inputs.push("-f", "lavfi", "-t", (c.dur + 2 / FPS).toFixed(3), "-i", `color=c=0x04070d:s=${W}x${H}:r=${FPS}`)
    // the closing picture's own motion: its surroundings (ambient), then the gate's water
    let tw = "", tb = `[${i}:v]`
    if (c.ambient) {
      tw += `${ambientIn(c, i, c.image)}${tb}[a${i}]overlay=x=AX${i}X:y=AY${i}Y:format=auto[${lbl}am];`
      tb = `[${lbl}am]`
    }
    if (c.water) {
      tw += `${waterIn(c, i, c.image.replace(/\.[^.]+$/, ""))}${tb}[w${i}]overlay=x=${Number(c.water.x)}:y=${Number(c.water.y)}:format=auto[${lbl}wt];`
      tb = `[${lbl}wt]`
    }
    tw += tb
    chains.push(
      `${tw}${c.image ? glide({ zoomFrom: 1.0, zoomTo: 1.08, ...c }, frames) : ""}format=yuv420p` +
        `,trim=end_frame=${frames},setpts=PTS-STARTPTS,settb=1/${FPS}[${c.flash ? `${lbl}nf` : `${lbl}pre`}]`,
    )
    if (c.flash) chains.push(flashOver(`${lbl}nf`, `${lbl}pre`, c))
  }
  if (c.icon) {
    // overlay (wordmark or title) fading in as a whole
    ringInputs.push(i)
    chains.push(
      `[RING${i}]format=rgba,fade=t=in:st=${c.icon.from}:d=${c.icon.fd}:alpha=1[ring${i}];` +
        `[${lbl}pre][ring${i}]overlay=x=${c.icon.x}:y=${c.icon.y}:eof_action=pass,format=yuv420p,settb=1/${FPS}[${lbl}]`,
    )
  }
})

// ring icon inputs come after the clips; patch their stream index and the icon's x position
for (const i of ringInputs) {
  const idx = inputs.filter((x) => x === "-i").length
  inputs.push("-loop", "1", "-t", clips[i].dur.toFixed(3), "-framerate", String(FPS), "-i", await clips[i].icon.png)
  for (let k = 0; k < chains.length; k++) chains[k] = chains[k].replace(`[RING${i}]`, `[${idx}:v]`)
}

// one shot at a time, so the frames of every shot are never in memory together
for (const x of ambientJobs) {
  const box = await x.job()
  const idx = inputs.filter((v) => v === "-i").length
  inputs.push("-framerate", String(FPS), "-i", path.join(box.dir, "%04d.png"))
  for (let k = 0; k < chains.length; k++)
    chains[k] = chains[k].replace(`[AIN:${x.i}]`, `[${idx}:v]`).replace(`AX${x.i}X`, String(box.x)).replace(`AY${x.i}Y`, String(box.y))
}

for (const x of waterJobs) {
  await x.job()
  const idx = inputs.filter((v) => v === "-i").length
  inputs.push("-framerate", String(FPS), "-i", path.join(x.dir, "%04d.png"))
  for (let k = 0; k < chains.length; k++) chains[k] = chains[k].replace(`[WIN:${x.i}]`, `[${idx}:v]`)
}

for (const x of extraInputs) {
  const idx = inputs.filter((v) => v === "-i").length
  inputs.push("-loop", "1", "-framerate", String(FPS), "-t", (x.dur + 2 / FPS).toFixed(3), "-i", path.join(ART, x.image))
  for (let k = 0; k < chains.length; k++) chains[k] = chains[k].replace(`[XIN:${x.tag}]`, `[${idx}:v]`)
}

// render shot by shot: each shot's part of the graph (the chains its picture depends on) is encoded
// on its own into a near-lossless intermediate, so the frames and layers of only one shot are ever
// in memory; the join below then works on those files alone
{
  const segs = chains.join(";").split(";").filter(Boolean)
  const producer = new Map()
  const labelsAt = (seg, end) => { const m = end ? seg.match(/(\[[^\]]+\])+$/) : seg.match(/^(\[[^\]]+\])+/); return m ? m[0].slice(1, -1).split("][") : [] }
  segs.forEach((seg, k) => { for (const l of labelsAt(seg, true)) producer.set(l, k) })
  const clipFiles = []
  for (let i = 0; i < clips.length; i++) {
    const need = new Set(), todo = [`c${i}`]
    while (todo.length) {
      const l = todo.pop()
      if (/^\d+:[va]$/.test(l) || !producer.has(l)) continue
      const k = producer.get(l)
      if (need.has(k)) continue
      need.add(k)
      todo.push(...labelsAt(segs[k], false))
    }
    const graph = path.join(tmp, `graph-c${i}.txt`)
    fs.writeFileSync(graph, [...need].sort((x, y) => x - y).map((k) => segs[k]).join(";"))
    const f = path.join(tmp, `clip${i}.mp4`)
    process.stdout.write(`  shot ${i + 1}/${clips.length}\r`)
    execFileSync("ffmpeg", [
      "-y", "-hide_banner", "-loglevel", "error",
      "-filter_complex_threads", "1", "-filter_threads", "1",
      ...inputs,
      "-filter_complex_script", graph,
      "-map", `[c${i}]`, "-an",
      "-threads", process.env.RENDER_THREADS ?? "2",
      "-c:v", "libx264", "-preset", fast ? "ultrafast" : "veryfast", "-crf", fast ? "18" : "8", "-pix_fmt", "yuv420p",
      f,
    ], { stdio: "inherit" })
    clipFiles.push(f)
  }
  inputs.length = 0
  chains.length = 0
  clipFiles.forEach((f, i) => {
    inputs.push("-i", f)
    chains.push(`[${i}:v]fps=${FPS},format=yuv420p,setpts=PTS-STARTPTS,settb=1/${FPS}[c${i}]`)
  })
}

// join on the absolute timeline: after each step the stream is exactly as long as the next `at`
let acc = "c0"
for (let i = 1; i < clips.length; i++) {
  const out = `j${i}`
  chains.push(
    clips[i].fadesIn
      ? `[${acc}][c${i}]xfade=transition=fade:duration=${FADE}:offset=${clips[i].start.toFixed(3)}[${out}]`
      : `[${acc}][c${i}]concat=n=2:v=1:a=0,settb=1/${FPS}[${out}]`, // same timebase as xfade expects
  )
  acc = out
}
if (tl.logo) {
  // campaign logo in a corner, like a TV channel bug: on every picture between the opening
  // (which carries the wordmark) and the closing title (which is the phoenix gate itself).
  // A shot can move it with `logo`: "tl" | "tr" (default) | "bl" | "br" | false (not shown), so it
  // never lies over a face
  const lg = tl.logo
  const first = clips.find((c) => c.kind === "shot")
  const last = clips.find((c) => c.kind === "title")
  const from = first.at, to = last ? last.at : END
  const corners = new Map()
  for (const c of clips) {
    if (c.at < from || c.at >= to || c.kind === "buildup" || c.kind === "title") continue
    const k = c.logo === undefined ? (lg.corner ?? "tr") : c.logo
    if (!k) continue
    if (!corners.has(k)) corners.set(k, [])
    corners.get(k).push(`between(t,${c.at},${c.until})`)
  }
  const logoIdx = inputs.filter((x) => x === "-i").length
  inputs.push("-loop", "1", "-framerate", String(FPS), "-t", END.toFixed(3), "-i", path.join(ROOT, lg.image))
  const h = Math.round(W * Number(lg.height ?? 0.075)) // as a share of the frame WIDTH
  const m = Math.round(W * Number(lg.margin ?? 0.024))
  const names = [...corners.keys()]
  const tags = names.map((_, k) => `[lg${k}]`).join("")
  chains.push(`[${logoIdx}:v]scale=-2:${h},format=rgba,colorchannelmixer=aa=${Number(lg.opacity ?? 0.6)}${names.length > 1 ? `,split=${names.length}${tags}` : "[lg0]"}`)
  names.forEach((k, n) => {
    const x = k.endsWith("r") ? `W-w-${m}` : String(m), y = k.startsWith("b") ? `H-h-${m}` : String(m)
    const out = n === names.length - 1 ? "lg" : `lgo${n}`
    chains.push(`[${acc}][lg${n}]overlay=x=${x}:y=${y}:enable='${corners.get(k).join("+")}':eof_action=pass,format=yuv420p,settb=1/${FPS}[${out}]`)
    acc = out
  })
}
if (debug) {
  // running time + shot number, to line the cuts up with the music
  const cues = clips.map((c, i) => `between(t,${c.at},${c.until})*${i + 1}`).join("+")
  chains.push(
    `[${acc}]drawtext=fontfile='${medium}':text='%{eif\\:t\\:d}.%{eif\\:mod(t*100\\,100)\\:d\\:2} s   shot %{eif\\:${cues.replace(/,/g, "\\,")}\\:d}':` +
      `fontsize=30:fontcolor=yellow:box=1:boxcolor=black@0.6:boxborderw=8:x=20:y=20[dbg]`,
  )
  acc = "dbg"
}
chains.push(`[${acc}]null[vout]`)

if (audio) {
  const audioIdx = inputs.filter((x) => x === "-i").length
  inputs.push("-i", audio)
  chains.push(
    `[${audioIdx}:a]atrim=start=${Number(tl.audioStart ?? 0)}:duration=${END.toFixed(3)},asetpts=PTS-STARTPTS,` +
      `afade=t=out:st=${(END - 2.5).toFixed(3)}:d=2.5[aout]`,
  )
}
// integrated loudness (LUFS) of a file's sound, optionally a segment of it
function loudness(file, start = 0, dur = null) {
  const af = "ebur128=framelog=quiet"
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(start), ...(dur ? ["-t", String(dur)] : []), "-i", file, "-vn", "-af", af, "-f", "null", "-"], { encoding: "utf8" })
  const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()
  if (!m) throw new Error(`cannot measure loudness of ${file}`)
  return Number(m[1])
}
let total = END
if (tl.prefix) {
  // a finished clip in front: same size/rate as the intro, its sound matched to the soundtrack's
  // loudness (a limiter keeps the raised peaks below clipping), then both joined in one encode
  const pf = path.join(ROOT, tl.prefix)
  // whole frames of the intro's rate, so the sound after the join stays in step with the picture
  const raw = Number(spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration", "-of", "csv=p=0", pf], { encoding: "utf8" }).stdout.trim())
  const pframes = Math.floor(raw * FPS)
  const gapFrames = Math.round(Number(tl.prefixGap ?? 0) * FPS)
  const pdur = (pframes + gapFrames) / FPS
  const limited = (g) => `aresample=44100,aformat=channel_layouts=stereo,volume=${g.toFixed(2)}dB,alimiter=limit=0.89:level=false`
  const gain = audio ? loudness(audio, Number(tl.audioStart ?? 0), END) - loudness(pf) : 0
  console.log(`⟳ Prefix ${tl.prefix}: ${(pframes / FPS).toFixed(2)} s + ${(gapFrames / FPS).toFixed(2)} s black, sound ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB to match the soundtrack`)
  const idx = inputs.filter((x) => x === "-i").length
  inputs.push("-i", pf)
  chains.push(
    `[${idx}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${FPS},format=yuv420p,trim=end_frame=${pframes},setpts=PTS-STARTPTS,tpad=stop=${gapFrames}:stop_mode=add:color=black[pv];` +
      `[${idx}:a]${limited(gain)},apad,atrim=duration=${pdur},asetpts=PTS-STARTPTS[pa];` +
      `[vout]null[iv];[aout]anull[ia];[pv][pa][iv][ia]concat=n=2:v=1:a=1[pvout][paout]`,
  )
  total = END + pdur
  tl.prefixDur = pdur
}
const vmap = tl.prefix ? "[pvout]" : "[vout]"
const amap = tl.prefix ? "[paout]" : "[aout]"
fs.mkdirSync(path.dirname(outFile), { recursive: true })
console.log(`⟳ Rendering ${clips.length} shots, ${END} s${fast ? " (fast preview)" : ""}${debug ? " with time overlay" : ""}…`)
execFileSync(
  "ffmpeg",
  [
    "-y", "-hide_banner", "-loglevel", "error",
    // few threads: every thread keeps its own frames of every layer (RENDER_THREADS, default 2)
    "-filter_complex_threads", "1", "-filter_threads", "1",
    ...inputs,
    // the graph goes in a file: with every shot layered it is longer than a command line may be
    "-filter_complex_script", (fs.writeFileSync(path.join(tmp, "graph.txt"), chains.join(";")), path.join(tmp, "graph.txt")),
    "-map", vmap,
    ...(audio ? ["-map", amap, "-c:a", "aac", "-b:a", "160k"] : ["-an"]),
    "-threads", process.env.RENDER_THREADS ?? "2",
    "-c:v", "libx264", "-preset", fast ? "ultrafast" : "slow", "-crf", fast ? "30" : "24",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", total.toFixed(3),
    outFile,
  ],
  { stdio: "inherit" },
)
// poster for the site: one second into the first character shot (the video starts in darkness)
if (outFile === path.join(ART, "intro.mp4")) {
  const first = clips.find((c) => c.kind === "shot")
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", String((tl.prefixDur ?? 0) + (first?.at ?? 0) + 1), "-i", outFile, "-frames:v", "1", "-q:v", "3", path.join(ART, "intro.jpg")])
}
fs.rmSync(tmp, { recursive: true, force: true })
const mb = (fs.statSync(outFile).size / 1048576).toFixed(1)
console.log(`✔ ${path.relative(ROOT, outFile)} (${mb} MB, ${total.toFixed(1)} s${audio ? ", with audio" : ", silent"})`)
