#!/usr/bin/env node
// Session art generator — asks ChatGPT's image model (through the Codex CLI, logged in with
// your ChatGPT account) for one illustration and wires it into the archive.
//
//   npm run art -- content/sessions/session-001.md          # art for a session note
//   npm run art -- content/sessions/session-001.md --force  # regenerate (overwrite)
//   npm run art -- --prompt "..." --out content/assets/x.webp  # any one-off image
//
// For a session note the scene comes from its frontmatter `art_prompt:`; when that is empty,
// ChatGPT picks the most striking moment from the note itself. The image is saved as
// content/assets/sessions/<note-name>.webp, the note's `art:` field is set, and the embed is
// written between the <!-- session-art --> markers.
//
// Requires: `codex` on PATH, logged in (`codex login`), with image generation available.
import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const STYLE = fs.readFileSync(path.join(ROOT, "scripts", "art-style.md"), "utf8").trim()
const TIMEOUT_MS = 15 * 60 * 1000
const MARK_START = "<!-- session-art:start -->"
const MARK_END = "<!-- session-art:end -->"

function die(msg) {
  console.error(`✖ ${msg}`)
  process.exit(1)
}

// ── args ────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const force = args.includes("--force")
const promptArg = opt("--prompt")
const outArg = opt("--out")
const note = args.find((a, i) => !a.startsWith("--") && !["--prompt", "--out"].includes(args[i - 1]))

let scene, outFile, notePath, noteText
if (note) {
  notePath = path.resolve(note)
  if (!fs.existsSync(notePath)) die(`Note not found: ${note}`)
  noteText = fs.readFileSync(notePath, "utf8")
  const fm = noteText.match(/^---\n([\s\S]*?)\n---\n?/)
  if (!fm) die("The note has no frontmatter (--- … ---).")
  const artPrompt = (fm[1].match(/^art_prompt:\s*(.*)$/m)?.[1] ?? "").trim().replace(/^["']|["']$/g, "")
  const body = noteText.slice(fm[0].length).replace(/<!--[\s\S]*?-->/g, "").trim()
  const name = path.basename(notePath, ".md")
  outFile = path.join(ROOT, "content", "assets", "sessions", `${name}.webp`)
  if (artPrompt) {
    scene = `Scene to depict:\n${artPrompt}`
  } else {
    if (body.replace(/[#>*\-\s]|TODO[^\n]*/g, "").length < 200)
      die("The note is still (almost) empty and has no art_prompt. Write the session first, or set art_prompt.")
    scene =
      "Read these tabletop RPG session notes (Czech) and depict the single most striking, " +
      "cinematic moment from them. Show the place and the action; characters may appear as " +
      "small or partially seen figures in uniform/gear.\n\nSESSION NOTES:\n" +
      body.slice(0, 12000)
  }
} else if (promptArg && outArg) {
  scene = `Scene to depict:\n${promptArg}`
  outFile = path.resolve(outArg)
} else {
  die("Usage: npm run art -- <session-note.md> [--force]   |   npm run art -- --prompt \"…\" --out <file.webp>")
}

if (fs.existsSync(outFile) && !force) die(`${path.relative(ROOT, outFile)} already exists. Use --force to regenerate.`)

// ── ask Codex / ChatGPT for the image ───────────────────────────────────────
const prompt = `You are producing one illustration for a tabletop RPG campaign journal website.

Use your built-in image generation tool to create exactly ONE image, landscape 16:9.
Do not invoke skills, sub-agents, \`claude\`, or any shell command. Do not create, read or edit files.
When the image is generated, reply with the single word DONE.

${scene}

ART DIRECTION (always applies):
${STYLE}
`

console.log("⟳ Requesting image from ChatGPT via Codex… (usually 1–3 min)")
const threadId = await new Promise((resolve, reject) => {
  const child = spawn(
    "codex",
    ["exec", "--json", "--skip-git-repo-check", "-s", "read-only", "--cd", os.tmpdir(), "-"],
    { stdio: ["pipe", "pipe", "pipe"] },
  )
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

const imgDir = path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"), "generated_images", threadId)
const pngs = fs.existsSync(imgDir)
  ? fs
      .readdirSync(imgDir)
      .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
      .map((f) => path.join(imgDir, f))
      .filter((f) => fs.statSync(f).size > 0)
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  : []
if (!pngs.length) die(`Codex finished but generated no image (looked in ${imgDir}).`)

fs.mkdirSync(path.dirname(outFile), { recursive: true })
await sharp(pngs[0]).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 84 }).toFile(outFile)
console.log(`✔ Saved ${path.relative(ROOT, outFile)} (from ${pngs[0]})`)

// ── wire it into the note ───────────────────────────────────────────────────
if (notePath) {
  const rel = path.relative(path.join(ROOT, "content"), outFile).split(path.sep).join("/")
  const file = path.basename(outFile)
  let text = noteText.replace(/^art:.*$/m, `art: ${rel}`)
  const embed = `${MARK_START}\n![[${file}|Session art]]\n${MARK_END}`
  const block = new RegExp(`${MARK_START}[\\s\\S]*?${MARK_END}`)
  if (block.test(text)) text = text.replace(block, embed)
  else text = text.replace(/^(---\n[\s\S]*?\n---\n)/, `$1\n${embed}\n`)
  fs.writeFileSync(notePath, text)
  console.log(`✔ Updated ${path.relative(ROOT, notePath)}`)
}
