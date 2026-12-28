# Sidor Tattoo — Ink in Motion (V8)

Soukromá pracovní verze prezentace tetovacího studia. Statický web v HTML, CSS a JavaScriptu včetně lokálních obrázků, fontů a knihoven GSAP/ScrollTrigger.

## Lokální spuštění

```bash
git clone https://github.com/Allessek/sidors.git
cd sidors
python3 -m http.server 8000
```

Otevři http://localhost:8000. Není potřeba instalovat npm balíčky ani sestavovat web.

## Struktura

- `index.html` — hlavní stránka
- `style.css`, `app.js`, `ink.js`, `studio-hours.js` — styly a interakce
- `steps.js` — růže v části „Jak to probíhá“ kreslená perem podle scrollu
- `picker.js` — postava a posuvník velikosti ve formuláři
- `src/kresby.py` — generátor SVG kreseb (růže, postava, ruka) vložených v `index.html`; potřebuje Python se shapely a numpy
- `src/pen3d.js` — zdroj 3D tetovacího pera v úvodu (Three.js); web načítá sestavený `assets/pen3d.min.js`
- `pravni.html` — návrh právních informací k doplnění
- `assets/` — fotografie, fonty a animační knihovny

## Úprava 3D pera

Po změně `src/pen3d.js` sestav soubor znovu (balíčky instaluj mimo repozitář nebo je necommituj):

```bash
npm install --no-save three@0.188.0 esbuild
npx esbuild src/pen3d.js --bundle --minify --format=iife --target=es2020 --legal-comments=eof --outfile=assets/pen3d.min.js
```

Bez WebGL se místo 3D pera ukáže původní kreslený strojek. Three.js je pod licencí MIT.

## Před zveřejněním

Ověřit souhlasy s použitím fotografií a dalších podkladů, provozovatele, IČO, sídlo, kontaktní údaje a otevírací dobu. Právní text není finální. Do té doby ponechat repozitář i web soukromé. Licence přiložených knihoven a fontů jsou uvedeny u zdrojů v `assets/`; tento projekt jako celek není zveřejněn pod open-source licencí.
