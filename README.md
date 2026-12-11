# PUPIL — Look Closer. Better Cat Healthcare.

This is a simple first version of the PUPIL website. It's a static site that needs no build step.

## Run it locally

```bash
cd pupil-web
python3 serve.py
```

`serve.py` is a plain Python server that turns off browser caching, so you always see the latest files. Plain `python3 -m http.server` works too, but after changes you must hard-refresh (Cmd+Shift+R) or old and new code can mix.

Then open http://localhost:5173. Any static server works (`npx serve`, etc.).

## Deploy

Upload the `pupil-web/` folder to any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages). Routing uses `#/path`, so no server rewrites are needed.

## Structure

```
index.html            app shell
styles/               tokens.css (palette, type), base.css (shell, cat, cursor), pages.css, print.css
src/app.js            router, header/footer, day/night pupil transition
src/state.js          settings (mode, cat on/off, cursor, reduced motion), saved in localStorage
src/config.js         brand asset paths ← swap logo files here
src/cursor.js         mouse cursor (day) / laser dot (night)
src/cat/photoCat.js   riso renderer for the resident cat: animated sprite sheets (run, pounce) + photos (sit, sleep), spot plate + ink
tools/gifsheet.py     animated GIF -> transparent sprite sheet (--silhouette or --photo)
tools/engrave.py      line engraving -> riso ink layer + solid spot plate
tools/crops.py        cuts the close-up fragments used on the home page and the intro cursor trail
tools/splitlogo.py    splits the colour lockup into its five letter-cats + type for the intro scatter
assets/cat/           cat photos (cropped); originals in assets/cat/src/. Sprite sizes/facing set in photoCat.js
src/cat/geometry.js   procedural cat silhouette (used for the body-language diagrams)
src/cat/engine.js     cat behavior: idle, watching, walking, chasing, stalking, jumping, grooming, curling, sleeping, waking + paw prints
src/pages/*.js        Home, Through Their Eyes, Language of Cats, Health & Care, Document Focus, Resources, About
assets/brand/         the two official lockups (colour + black): originals and transparent *-cut.png versions
```

## Notes

- **Logo**: one logo system, two versions only: the colour lockup and the black lockup, both with the PUPIL wordmark and tagline. Large placements show colour by day and black (as white) at night. The header and footer use black (white at night). The About page shows both on white cards. All logo HTML comes from `logo()` in `src/ui.js`; paths are in `src/config.js`. The cutouts are made with `tools/cutout.py` (`--mono` for the black version).
- **Why no framework**: Node.js isn't installed on this machine, so the site uses native ES modules and runs anywhere. It can be moved into Vite + React/TypeScript later without changing the design.
- **Document Focus** runs entirely in the browser. Files are not uploaded or stored. PDF text is extracted with pdf.js, loaded on demand from jsDelivr. Detection is rule-based pattern matching, not AI, and it makes no coverage decisions. Scanned images (no text layer) aren't supported. An AI analysis step would need a small server that keeps the API key out of the frontend; that isn't built.
- **Resources** lists real organizations, but hours, fees and eligibility change. Verify them before launch.
- **Vision effects** are illustrative approximations, labeled on the page.
- **Missing**: photography (no supplied images yet), and Care Journal ordering (intentionally not built).
