# Stargate Phoenix session logs — instructions for Claude

A tiny custom static site: `sessions/*.md` → `src/build.mjs` → `dist/` → GitHub Pages.
The site has only two things: session logs and their AI session art. Read `README.md` first.
Czech prose; English only in small "terminal" labels. This repo does NOT use any dance-diary
pipeline: edit, commit and push to `main` directly.

## Turning raw notes into a session log

1. Create `sessions/session-NNN.md` from `templates/session.md` (3-digit number). Fill `title`
   (short, evocative), `session`, `date` (real play date), `summary` (1–2 sentences for the home
   page card), optionally `ingame`.
2. The log body is the user's notes EXACTLY as given: same bullets, same wording, same order,
   as a Markdown list. Never rewrite, restyle, shorten, merge or "fix" them. If a transcript
   contradicts a note, tell the user and change it only when they say so.
3. Fill only the frontmatter yourself (`title`, `summary`); ask if unsure.
4. Session art: up to 10 pictures, the cover + the funniest moments. `npm run art -- sessions/session-NNN.md`
   (add `--transcript <file>` if there is one) plans them into the log's `art:` list and draws
   them (1–3 min each, needs `codex` logged in). Each item lists EXACTLY the characters in the
   picture (fewer than were there is fine for a joke, never more). Look at every image; wrong
   people count, text or logos ⇒ redraw with `--only N`. New characters: add them to
   `sessions/cast.md` first. Transcripts stay local (`transcripts/` is git-ignored).
5. Check with `npm run dev` → `http://localhost:8080/stargate-phoenix-dm-janinko/`. When the user
   approves, remove `draft: true`, commit, push.

## Rules

- Everything is public. Warn before publishing anything that looks private or a spoiler.
- Every link in the output stays relative (the site lives under `/stargate-phoenix-dm-janinko/`).
- No official Stargate logos, screenshots or show artwork; original art only.
- Dates are formatted in UTC (`cs-CZ`) so local and CI builds are identical.
