# Stargate Phoenix — session logs

Neoficiální deník kampaně **Stargate Phoenix** (D&D): zápisky z herních sezení a ke každému
session art vygenerovaný AI ze zápisu. Vlastní malý generátor statického webu (Node.js),
publikovaný na GitHub Pages: **https://tkadlecekk.github.io/stargate-phoenix-dm-janinko/**

> ⚠️ Web i repozitář jsou **veřejné**.

## Spuštění na localhostu

Potřebuješ Node.js 22 nebo novější.

```bash
npm ci              # jednou po naklonování
npm run preview     # přesně to, co bude na GitHub Pages
npm run dev         # totéž + zobrazí i návrhy (draft: true)
```

Otevři **http://localhost:8080/stargate-phoenix-dm-janinko/**. Web běží pod stejnou cestou jako na
GitHubu a sám se přestaví, když změníš zápis nebo styl; stačí obnovit stránku. `Ctrl+C` ukončí.

## Nové sezení

1. Zkopíruj `templates/session.md` → `sessions/session-002.md` (číslo na 3 místa).
2. Vyplň `title`, `session`, `date`, `summary` a vlož zápisky (odrážky, jak je máš).
3. Vygeneruj session art: `npm run art -- sessions/session-002.md` (viz níže)
4. Podívej se na výsledek (`npm run dev`), pak smaž řádek `draft: true`.
5. `git add -A && git commit -m "Session 002" && git push` → web se za ~1 minutu aktualizuje.

## Session art

```bash
npm run art -- sessions/session-002.md
npm run art -- sessions/session-002.md --transcript transcripts/session-002.txt
```

K sezení patří 3–10 obrázků: titulní (nejsilnější moment) a nejvtipnější momenty.

1. ChatGPT přečte zápis (a volitelně přepis) a vybere scény. Výběr zapíše do zápisu jako seznam
   `art:` (popisek, **přesný seznam postav na obrázku**, popis scény). Můžeš ho upravit.
2. Každou scénu nakreslí ChatGPT (image model přes Codex CLI přihlášený tvým ChatGPT účtem,
   `codex login`) do `sessions/art/session-002-1.webp`, `-2.webp`, …

- Vzhled postav: `sessions/cast.md` (posílá se s každým obrázkem, aby postavy vypadaly stejně).
- Jednotný styl: `scripts/art-style.md`.
- Jeden obrázek znovu: `--only 3`. Nový výběr scén: `--plan`. Všechny znovu: přepínač `--force`.
- Přepisy si dávej do `transcripts/`: složka je v `.gitignore`, na GitHub se nedostane.

## Struktura

| Cesta | Obsah |
| --- | --- |
| `sessions/session-NNN.md` | Zápisky ze sezení |
| `sessions/art/session-NNN-K.webp` | Session art (1 = titulní, další = galerie) |
| `sessions/cast.md` | Vzhled postav pro session art |
| `templates/session.md` | Šablona nového zápisu |
| `src/build.mjs` | Generátor webu → `dist/` |
| `src/style.css` | Vzhled |
| `src/carousel.js` | Karusel session art |
| `src/serve.mjs` | Lokální náhled |
| `scripts/session-art.mjs` | Generátor session art |
| `intro/timeline.json` | Časová osa videa úvodní znělky: kdy začíná který záběr (`at`), střih/prolnutí, hudba |
| `scripts/intro-video.mjs` | Video úvodní znělky: `npm run intro` (finální), `npm run intro -- --fast --debug` (rychlý náhled s časem v obraze) |
| `audio/phoenix-gate.mp3` | Hudba k úvodní znělce (vlastní skladba) |
| `local/` | Jen lokální soubory, nikdy se nepublikují (v `.gitignore`) |
| `design/icon.svg` | Favicon (prstenec brány) |
| `.github/workflows/deploy.yml` | Build a nasazení při pushi do `main` |
