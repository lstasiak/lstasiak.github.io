/**
 * palettes.js: colours for the animated backgrounds, shared by the site and the lab.
 *
 * The site has two themes: day (Pompeian red on lime plaster) and night (Nocturne: deep night
 * blue, moonlight and starlight; the network's hubs are the stars). The other palettes are
 * kept for experiments in the lab. `css` is used by the lab only; the site's page colours
 * live in src/styles/global.css and must match the two themes here.
 */
export const PALETTES = {
  nocturne: {
    label: 'Nocturne (night)',
    css: { bg: '#060814', panel: 'rgba(10,13,30,.86)', field: '#0f1430', line: '#1c2346', ink: '#eef1ff', 'ink-2': '#cdd3f0', muted: '#97a0c8', accent: '#aab8ff', 'accent-ink': '#0a0f2e', scrim: '6,8,20' },
    twinkle: 0.8,
    network: { edge: [118, 128, 190], node: [214, 222, 255], hub: [255, 236, 196], signal: [176, 196, 255], wave: [255, 244, 220] },
    tesserae: { ground: [18, 22, 46], groundAlt: [24, 29, 58], ink: [8, 10, 24], bone: [234, 237, 250], ochre: [228, 198, 130], terracotta: [124, 104, 204], vermilion: [170, 188, 255], slate: [66, 92, 158] },
    spin: [120, 138, 220, 0.5],
  },
  pompeian: {
    label: 'Pompeian red (day)',
    light: true,
    css: { bg: '#f3efe7', panel: 'rgba(250,247,241,.9)', field: '#ebe5da', line: '#d9d0c1', ink: '#1b1a18', 'ink-2': '#3b3833', muted: '#615b52', accent: '#b8321f', 'accent-ink': '#fff6f0', scrim: '243,239,231' },
    network: { edge: [96, 88, 78], node: [58, 54, 48], hub: [184, 50, 31], signal: [184, 50, 31], wave: [214, 120, 40] },
    tesserae: { ground: [226, 219, 205], groundAlt: [216, 208, 192], ink: [40, 36, 32], bone: [252, 249, 242], ochre: [196, 146, 64], terracotta: [168, 64, 40], vermilion: [184, 50, 31], slate: [70, 86, 104], light: true, bed: 'rgba(120,100,70,0.12)' },
    spin: [58, 54, 48, 0.32],
  },
  coral: {
    label: 'Coral',
    css: { bg: '#0b0e13', panel: 'rgba(14,18,25,.86)', field: '#141b25', line: '#232c39', ink: '#e8ecf2', 'ink-2': '#c9d1dc', muted: '#9aa6b6', accent: '#ff7a59', 'accent-ink': '#1a0d08', scrim: '11,14,19' },
    network: { edge: [132, 152, 182], node: [196, 208, 226], hub: [255, 122, 89], signal: [255, 150, 112], wave: [255, 206, 170] },
    tesserae: { ground: [30, 37, 48], groundAlt: [37, 45, 58], ink: [20, 24, 31], bone: [228, 216, 195], ochre: [209, 154, 70], terracotta: [199, 90, 60], vermilion: [255, 122, 89], slate: [96, 122, 154] },
    spin: [96, 122, 154, 0.72],
  },
  porphyry: {
    label: 'Porphyry and gold',
    css: { bg: '#110b0e', panel: 'rgba(24,15,19,.86)', field: '#20141a', line: '#35232b', ink: '#f1e8ea', 'ink-2': '#d8c8cc', muted: '#ad979d', accent: '#e8607e', 'accent-ink': '#2a0710', scrim: '17,11,14' },
    network: { edge: [168, 132, 146], node: [230, 214, 218], hub: [232, 96, 126], signal: [242, 168, 112], wave: [255, 220, 196] },
    tesserae: { ground: [40, 24, 31], groundAlt: [51, 31, 39], ink: [22, 12, 16], bone: [238, 228, 214], ochre: [212, 170, 96], terracotta: [152, 42, 64], vermilion: [232, 96, 126], slate: [124, 102, 136] },
    spin: [152, 72, 98, 0.62],
  },
  glacier: {
    label: 'Glacier',
    css: { bg: '#070b12', panel: 'rgba(11,17,27,.86)', field: '#101a28', line: '#1c2a3d', ink: '#e9f1fa', 'ink-2': '#c6d4e4', muted: '#8ea2ba', accent: '#7cc4ff', 'accent-ink': '#03142a', scrim: '7,11,18' },
    network: { edge: [112, 140, 180], node: [204, 222, 242], hub: [124, 196, 255], signal: [168, 220, 255], wave: [236, 246, 255] },
    tesserae: { ground: [22, 30, 44], groundAlt: [28, 38, 55], ink: [11, 16, 25], bone: [232, 238, 244], ochre: [150, 192, 232], terracotta: [66, 118, 190], vermilion: [124, 196, 255], slate: [92, 112, 152] },
    spin: [90, 132, 192, 0.62],
  },
};

export const THEMES = { day: 'pompeian', night: 'nocturne' };

/** The site's theme, as set on <html data-theme> before first paint. */
export const currentTheme = () => (document.documentElement.dataset.theme === 'day' ? 'day' : 'night');

export const themePalette = () => PALETTES[THEMES[currentTheme()]];

/** Network options that depend on the palette. */
export const networkLook = (p) => ({ colors: p.network, twinkle: p.twinkle ?? 0, blend: p.light ? 'source-over' : 'lighter' });

/** Run fn(palette) whenever the site's theme toggle switches day and night. */
export function onThemeChange(fn) {
  document.addEventListener('themechange', () => fn(themePalette()));
}
