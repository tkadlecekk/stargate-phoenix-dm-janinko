# Stargate Phoenix — Phoenix Command

Neoficiální deník kampaně **Stargate Phoenix** (D&D). Statický web z Markdownu postavený na
[Quartz 5](https://quartz.jzhao.xyz) (v5.4.2, celá kopie je v repozitáři), publikovaný na
GitHub Pages: **https://tkadlecekk.github.io/stargate-phoenix-janinko/**

> ⚠️ Web i repozitář jsou **veřejné**. Nepiš sem nic, co nemá vidět kdokoli s odkazem
> (spoilery pro ostatní hráče, soukromé věci).

## Lokální náhled (stejný výstup jako na GitHub Pages)

Potřebuješ Node.js ≥ 22.22 (`node -v`).

```bash
npm ci                       # jednou po naklonování
npx quartz plugin install    # jednou po naklonování (pluginy podle quartz.lock.json)
npm run preview              # build + server + auto-reload
```

Otevři **http://localhost:8080/stargate-phoenix-janinko/**. Web běží pod stejnou cestou jako na
GitHubu, takže odkazy a obrázky se chovají stejně. GitHub Actions spouští stejný `npx quartz build`
nad stejnou kopií Quartz a stejným lockfilem pluginů.

## Nové sezení

1. Zkopíruj `content/templates/session.md` → `content/sessions/session-002.md` (číslo na 3 místa).
2. Vyplň zápis. Postavy, planety a frakce odkazuj jako `[[Jméno]]`; nové stránky zakládej
   ze šablon v `content/templates/` (npc, planet, faction, mission, technology, intel).
3. Vygeneruj session art (viz níže).
4. Doplň řádek do `content/timeline.md` a do „Recent activity“ na `content/index.md`.
5. `git commit` + `git push` → GitHub Actions web za pár minut nasadí.

Nebo to celé nech na Claude Code: dej mu surové poznámky, postup má v `CLAUDE.md`.

## Session art (ChatGPT)

```bash
npm run art -- content/sessions/session-001.md     # vygeneruje a vloží do zápisu
```

Přidáním přepínače `--force` za cestu vygeneruješ novou verzi (přepíše starou).

Skript pošle zadání do ChatGPT image modelu přes **Codex CLI** (přihlášený tvým ChatGPT účtem,
`codex login`), uloží `content/assets/sessions/session-001.webp`, nastaví `art:` ve frontmatteru
a vloží obrázek mezi značky `<!-- session-art:start/end -->`.

- Scénu určuje `art_prompt:` ve frontmatteru zápisu. Když je prázdný, ChatGPT si sám vybere
  nejsilnější moment ze zápisu.
- Jednotný styl všech obrázků je v `scripts/art-style.md`.
- Libovolný jiný obrázek: `npm run art -- --prompt "…" --out content/assets/neco.webp`.

## Struktura

| Cesta | Obsah |
| --- | --- |
| `content/index.md` | Úvodní stránka (Phoenix Command) |
| `content/sessions/` | Zápisky ze sezení |
| `content/missions/` | Hlášení z misí |
| `content/personnel/` | Hráčské postavy a NPC |
| `content/planets/` | Planety, adresy bran, základny |
| `content/factions/` | Frakce |
| `content/technology/` | Technologie a artefakty |
| `content/intelligence/` | Informace, hypotézy, záhady |
| `content/personal-journal/` | Osobní deník medika |
| `content/timeline.md` | Časová osa |
| `content/templates/` | Šablony (nepublikují se) |
| `content/assets/` | Obrázky |
| `quartz.config.yaml` | Konfigurace webu (název, barvy, fonty, pluginy) |
| `quartz/styles/custom.scss` | Vzhled Phoenix Command |
| `quartz/static/` | Favicon, obrázek pro sdílení odkazů |
| `design/icon.svg` | Zdroj faviconu |
| `scripts/` | Generátor session art |

Speciální bloky: `> [!briefing]`, `> [!classified]`, `> [!medical]`; adresa brány
`<span class="gate-address">…</span>`. Stránka s `draft: true` ve frontmatteru se nepublikuje.

Funguje i jako Obsidian vault: otevři složku `content/`.
