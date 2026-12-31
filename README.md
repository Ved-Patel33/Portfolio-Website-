# Ved Patel, portfolio

A static site with no build step. Vercel serves this folder as it is.

## The idea

The homepage is an arc-reactor-style power core. Scrolling pulls the camera back and shows that the core is the engine of a fighter jet, which then flies between the sections. The reactor and the jet are original shapes generated in code, so there are no model files to license.

## Run it

```bash
npx http-server .
```

Open it through a server. JavaScript modules do not load from a `file://` address.

## Where things are

- `index.html`: all the words. Edit projects and jobs here.
- `css/styles.css`: type scale, 12-column grid and the one accent colour, set at the top.
- `js/scene.js`: camera poses. Each `data-key` marker in the HTML names a pose, and scrolling blends between them.
- `js/jet.js`, `js/reactor.js`: the 3D models.
- `js/control.js`: the roll control demo.
- `js/main.js`: page behaviour, the ground support panel and small illustrations.
- `vendor/three.min.js`: the parts of three.js 0.188.0 this site uses, bundled with esbuild.

Visitors who prefer reduced motion get still poses instead of camera moves. Browsers without WebGL get a flat version.

## Photos

Photos are in `images/`.

## Licences

Three.js is MIT. The fonts, Archivo and B612, use the SIL Open Font License. Their licence files are in `vendor/` and `fonts/`.
