# Stargate Phoenix campaign journal — instructions for Claude

Quartz 5 site (full Quartz copy in this repo). Content = Markdown in `content/`. Site language:
Czech prose, English "terminal" labels (section names, callout titles). Read `README.md` first.

## After a session: turning raw notes into the archive

Input: the user's raw notes (any form). Output, in one commit:

1. **Session note** `content/sessions/session-NNN.md` from `content/templates/session.md`
   (3-digit number, `session:` and `date:` set, title `Session NNN — <krátký název>`).
   Fill every section; drop a section only if it has nothing. Keep the user's facts. Never invent
   plot, names, or rules outcomes. If something is unclear, leave `TODO:` and tell the user.
2. **Link everything**: every NPC, planet, faction, technology, mission mentioned gets a `[[wikilink]]`.
   For each target that does not exist yet, create its page from the matching template
   (`npc`, `planet`, `faction`, `technology`, `mission`, `intel`) in the right folder.
   For each existing one, append what this session revealed and a `- [[session-NNN]]: …` line.
3. **Intelligence**: new clues and hypotheses go to `content/intelligence/`; mark resolved ones.
4. **Timeline**: add a row to `content/timeline.md`.
5. **Home**: put the session at the top of "Recent activity" in `content/index.md` (keep ~5 items).
6. **Personal journal**: only if the user gives an in-character entry. Never write the character's
   voice on your own.
7. **Session art**: set `art_prompt:` only if the user wants a specific scene, then run
   `npm run art -- content/sessions/session-NNN.md` (1–3 min; needs `codex` logged in).
   Look at the resulting image; if it shows text/logos or misses the scene, regenerate (add the
   overwrite flag described in `scripts/session-art.mjs`).
8. **Verify** with `npm run preview` → `http://localhost:8080/stargate-phoenix-janinko/`: the session
   page renders, the image shows, no link is broken. Then commit and push to `main`.

## Rules

- Everything here is **public** (public repo + GitHub Pages). Warn before writing anything that looks
  private or a spoiler for other players.
- Filenames: lowercase-kebab-case ASCII (`planet-p3x-123.md`), human title in `title:` frontmatter.
- No official Stargate logos, screenshots or show artwork; original images only (session art).
- Do not edit Quartz internals (`quartz/` except `quartz/styles/custom.scss` and `quartz/static/`)
  unless asked. Upgrading Quartz: `npx quartz upgrade`.
