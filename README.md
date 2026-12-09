# lstasiak.github.io

Personal site and portfolio of Łukasz Stasiak, built with [Astro](https://astro.build) and served by GitHub Pages at
**https://lstasiak.github.io**.

Three live simulations run in the page, written in plain JavaScript on a 2D canvas with no libraries:

| Where | What | Code |
|---|---|---|
| Hero | Irregular sensor streams cut into tokens and set like tesserae into a mosaic panel, the idea behind Emblema. The stream labels are set in `src/data/site.ts` (`heroChannels`). | `public/bg/mosaic.js` |
| Ising project card | The 2D Ising model at its critical temperature, under Metropolis dynamics. | `public/bg/ising.js` |
| Contact | A scale-free network growing by preferential attachment with a spatial kernel, with random-walk packets and k-hop message-passing waves. Click to send a wave. | `public/bg/network.js` |

The site has a day theme (Pompeian red) and a night theme (Nocturne), switched in the navigation and
remembered per visitor; it starts from the visitor's system setting. Page colours are in
`src/styles/global.css`, canvas colours in `public/bg/palettes.js`.

All animations pause when off-screen or in a hidden tab, and draw a still frame under
`prefers-reduced-motion`. Tune them, and try other palettes, in the lab: `/lab.html`.

## Run locally

Requires Node.js 22.23 or newer.

```sh
npm install
npm run dev        # http://localhost:4321, reloads on save
npm run build      # static site in dist/
npm run preview    # serve dist/
```

## Edit the content

- `src/data/site.ts`: name, role, links, About text, path, skills. Set `email` or `cv` there to show them.
- `src/data/projects.ts`: project cards, in display order.
- `src/components/Emblema.astro`: the featured project section.
- `src/styles/global.css`: colours, type and shared components.

## Deploy

1. Create a public repository named `lstasiak.github.io` and push this folder to its `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` builds and deploys the site with `.github/workflows/deploy.yml`.
