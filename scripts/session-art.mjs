#!/usr/bin/env node
// Session art — 3 to 10 illustrations per session, drawn by ChatGPT's image model through the
// Codex CLI (logged in with your ChatGPT account: `codex login`).
//
//   npm run art -- sessions/session-002.md
//       1. if the log has no `art:` list yet, ChatGPT reads the log and plans the pictures:
//          one cover (the most striking moment) + the funniest moments (3–10 in all). The plan is
//          written into the log's frontmatter (`art:`) so you can read and edit it.
//       2. every planned picture without an image file is drawn:
//          sessions/art/session-002-1.webp (cover), -2.webp, …
//
//   … --transcript path/to/transcript.txt   also give ChatGPT the session transcript when planning
//   … --plan                                re-plan (overwrites the `art:` list)
//   … --only 3                              (re)draw picture 3 only
//   … --force                               redraw every picture
//
// Each `art:` item: caption (Czech, shown on the site), characters (names from sessions/cast.md —
// EXACTLY who is in the picture), scene (English description for the image model).
import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import matter from "gray-matter"
import sharp from "sharp"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const ART_DIR = path.join(ROOT, "sessions", "art")
const STYLE = fs.readFileSync(path.join(ROOT, "scripts", "art-style.md"), "utf8").trim()
// the one gate design: a picture plus its description, attached only to scenes at the gate
const GATE_REF = path.join(ROOT, "design", "gate", "reference.webp") // the reference gate (scripts/gate-final.sh)
const GATE_TEXT = fs.readFileSync(path.join(ROOT, "scripts", "art-gate.md"), "utf8").trim()
const CAST = parseCast(fs.readFileSync(path.join(ROOT, "sessions", "cast.md"), "utf8"))
const TIMEOUT_MS = 15 * 60 * 1000
const NO_TOOLS = "Do not invoke skills, sub-agents, `claude`, or any shell command. Do not create, read or edit files."

const die = (msg) => {
  console.error(`✖ ${msg}`)
  process.exit(1)
}

function parseCast(text) {
  const cast = {}
  for (const block of text.split(/^## /m).slice(1)) {
    const [name, ...rest] = block.split("\n")
    cast[name.trim()] = rest.join(" ").replace(/\s+/g, " ").trim()
  }
  return cast
}

// ── args ────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const flag = (name) => args.includes(name)
const valued = ["--transcript", "--only", "--prompt", "--out", "--ref", "--characters"]
// a scene at the gate: forced with --gate / --no-gate, otherwise read from the scene text
const atGate = (scene) =>
  flag("--gate") ? true : flag("--no-gate") ? false : /\b(gate|dial|DHD|dial-home|event horizon|wormhole)\b/i.test(scene)
const note = args.find((a, i) => !a.startsWith("--") && !valued.includes(args[i - 1]))

// ── run codex once; returns { threadId, lastMessage } ───────────────────────
async function codex(prompt, { schema, images = [] } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sg-art-"))
  const last = path.join(tmp, "last.txt")
  const argv = ["exec", "--json", "--skip-git-repo-check", "-s", "read-only", "--cd", tmp, "-o", last]
  if (schema) {
    fs.writeFileSync(path.join(tmp, "schema.json"), JSON.stringify(schema))
    argv.push("--output-schema", path.join(tmp, "schema.json"))
  }
  for (const img of images) argv.push("-i", img)
  argv.push("-")
  const threadId = await new Promise((resolve, reject) => {
    const child = spawn("codex", argv, { stdio: ["pipe", "pipe", "pipe"] })
    let id = null
    let buf = ""
    let errTail = ""
    const timer = setTimeout(() => {
      child.kill("SIGTERM")
      reject(new Error(`Codex did not finish within ${TIMEOUT_MS / 60000} min`))
    }, TIMEOUT_MS)
    child.stdout.on("data", (d) => {
      buf += d
      let nl
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        try {
          const ev = JSON.parse(line)
          if (!id && ev.thread_id) id = ev.thread_id
          if (ev.type === "error" || ev.type === "turn.failed") errTail += JSON.stringify(ev) + "\n"
        } catch {}
      }
    })
    child.stderr.on("data", (d) => (errTail = (errTail + d).slice(-4000)))
    child.on("close", (code) => {
      clearTimeout(timer)
      if (code !== 0) return reject(new Error(`codex exited with ${code}\n${errTail}`))
      if (!id) return reject(new Error("Codex reported no thread_id"))
      resolve(id)
    })
    child.stdin.end(prompt)
  }).catch((e) => die(e.message))
  const lastMessage = fs.existsSync(last) ? fs.readFileSync(last, "utf8") : ""
  fs.rmSync(tmp, { recursive: true, force: true })
  return { threadId, lastMessage }
}

// ── draw one picture ────────────────────────────────────────────────────────
async function draw(scene, outFile) {
  // --ref a.webp[,b.webp]: pictures the drawing must stay consistent with (one-off mode)
  const refs = opt("--ref") ? opt("--ref").split(",").map((f) => path.resolve(f.trim())) : []
  const gate = atGate(scene)
  const images = gate ? [...refs, GATE_REF] : refs
  const prompt = `You are producing one illustration for a tabletop RPG campaign journal website.

Use your built-in image generation tool to create exactly ONE image, landscape 16:9.
${NO_TOOLS}
When the image is generated, reply with the single word DONE.

${scene}

ART DIRECTION (always applies):
${STYLE}
${gate ? `\n${GATE_TEXT}\n` : ""}`
  const { threadId } = await codex(prompt, { images })
  const imgDir = path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"), "generated_images", threadId)
  const imgs = fs.existsSync(imgDir)
    ? fs
        .readdirSync(imgDir)
        .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
        .map((f) => path.join(imgDir, f))
        .filter((f) => fs.statSync(f).size > 0)
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
    : []
  if (!imgs.length) die(`Codex finished but generated no image (looked in ${imgDir}).`)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  await sharp(imgs[0]).resize({ width: 1600, height: 900, fit: "cover" }).webp({ quality: 84 }).toFile(outFile)
}

function sceneText(item) {
  const names = item.characters ?? []
  const unknown = names.filter((n) => !CAST[n])
  if (unknown.length) console.warn(`  ! not in sessions/cast.md: ${unknown.join(", ")}`)
  const who = names.map((n) => `- ${n}: ${CAST[n] ?? "(not in the cast list; describe from the scene)"}`).join("\n")
  return `SCENE:
${item.scene}

NAMED CHARACTERS IN THE PICTURE — exactly ${names.length}, drawn as described:
${who || "- none"}
Any other figure appears ONLY if the scene text above explicitly asks for it.`
}

// ── one-off picture ─────────────────────────────────────────────────────────
if (!note) {
  const p = opt("--prompt")
  const out = opt("--out")
  if (!p || !out)
    die('Usage: npm run art -- sessions/session-NNN.md [--transcript file] [--plan] [--only N] [--force]\n       npm run art -- --prompt "…" --out file.webp [--ref a.webp[,b.webp]] [--characters "A,B"] [--gate|--no-gate]')
  console.log("⟳ Drawing one picture…")
  // --characters "A,B": names from sessions/cast.md, drawn as described there
  const characters = opt("--characters")
  const scene = characters ? sceneText({ scene: p, characters: characters.split(",").map((n) => n.trim()) }) : `SCENE:\n${p}`
  await draw(scene, path.resolve(out))
  console.log(`✔ Saved ${out}`)
  process.exit(0)
}

// ── session log ─────────────────────────────────────────────────────────────
const notePath = path.resolve(note)
if (!fs.existsSync(notePath)) die(`Log not found: ${note}`)
const slug = path.basename(notePath, ".md")
const file = matter(fs.readFileSync(notePath, "utf8"))
let plan = Array.isArray(file.data.art) ? file.data.art : null

if (!plan || flag("--plan")) {
  const body = file.content.trim()
  if (body.replace(/[#>*\-\s]/g, "").length < 200) die("The log is still (almost) empty. Write the session first.")
  const tPath = opt("--transcript")
  const transcript = tPath ? fs.readFileSync(path.resolve(tPath), "utf8").slice(0, 120000) : ""
  console.log(`⟳ ChatGPT is choosing the scenes${transcript ? " (log + transcript)" : ""}…`)
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["art"],
    properties: {
      art: {
        type: "array",
        minItems: 3,
        maxItems: 10,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["caption", "characters", "scene"],
          properties: {
            caption: { type: "string" },
            characters: { type: "array", items: { type: "string" } },
            scene: { type: "string" },
          },
        },
      },
    },
  }
  const { lastMessage } = await codex(
    `You plan the illustrations for one session of a tabletop RPG campaign (Czech players).
${NO_TOOLS} Answer only with the JSON the schema asks for.

Choose 3 to 10 pictures (more for a session with many funny moments):
1. the COVER: the single most striking, cinematic moment of the session;
2. then the FUNNIEST in-game moments (things that happened to the characters in the story;
   never out-of-game table talk, rules discussions or snacks).

For each picture:
- caption: short witty Czech caption shown under the picture (max ~60 characters).
- characters: EXACTLY the named characters visible in the picture, using the cast names below.
  Never more people than were really there in that moment; fewer is fine if the joke reads better.
  Unnamed extras only if the moment really had them, and then say so in the scene text.
- scene: an English description for an image model: place, action, each character's pose and
  expression, lighting. Drawable as one still image without any text.

CAST (names to use): ${Object.keys(CAST).join(", ")}

SESSION LOG (Czech):
TITLE: ${file.data.title}
${body}
${transcript ? `\nSESSION TRANSCRIPT (Czech/Slovak, speakers marked; GM voices NPCs):\n${transcript}` : ""}`,
    { schema },
  )
  try {
    plan = JSON.parse(lastMessage).art
  } catch {
    die(`ChatGPT did not return a valid plan:\n${lastMessage.slice(0, 2000)}`)
  }
  file.data.art = plan
  fs.writeFileSync(notePath, matter.stringify(file.content, file.data))
  console.log(`✔ Planned ${plan.length} pictures, written to the log's \`art:\` list:`)
  plan.forEach((p, i) => console.log(`  ${i + 1}. ${p.caption}  [${(p.characters ?? []).join(", ")}]`))
}

const only = opt("--only") ? Number(opt("--only")) : null
const force = flag("--force") || only !== null
for (const [i, item] of plan.entries()) {
  const n = i + 1
  if (only !== null && n !== only) continue
  const out = path.join(ART_DIR, `${slug}-${n}.webp`)
  if (fs.existsSync(out) && !force) {
    console.log(`  ${n}. exists, skipped (${path.relative(ROOT, out)})`)
    continue
  }
  console.log(`⟳ ${n}/${plan.length} ${item.caption} … (1–3 min)`)
  await draw(sceneText(item), out)
  console.log(`✔ ${path.relative(ROOT, out)}`)
}
console.log("Done. Look at them with `npm run dev`; redraw one with --only N.")
