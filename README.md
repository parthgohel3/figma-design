# figma-design

Design work built for Figma.

## portfolio-plugin

A Figma plugin that builds Parth Gohel's portfolio and résumé as an interactive one-page prototype.

It creates two pages:

- **Portfolio**: a 1440 px one-page site with a nav, hero, auto-scrolling services strip, selected work, about, services, résumé and contact sections.
- **Components**: the reusable parts (button, nav link, project card, service row, skill chip, marquee), each with a hover state.

The prototype is wired up: nav links and buttons scroll to their sections, cards and rows animate on hover, and the services strip loops on its own.

### Run it

1. Open a design file in the Figma desktop app.
2. Go to Menu > Plugins > Development > Import plugin from manifest, and choose `portfolio-plugin/manifest.json`.
3. Run "Parth Gohel Portfolio Builder", then press Present to try the prototype.

### Still to fill in

- Contact email (placeholder), Upwork link and the résumé PDF button.
- Real cover images for the project cards (they are colour blocks with initials for now).

## pdf

`pdf/Parth-Gohel-Portfolio.pdf` is the same portfolio as a 7-page, 16:9 PDF for presenting or sending. Its nav links jump between pages.

To rebuild it after editing `pdf/portfolio.html`, run `node pdf/render.js` (needs Playwright).
