// Renders the PNG icons from icon.svg. Run again only if the SVG changes: node scripts/icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const full = svg.replace(' rx="96"', ''); // square corners where the system applies its own mask
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
for (const [name, size, art, inset] of [
  ['icon-192', 192, svg, 0],
  ['icon-512', 512, svg, 0],
  ['icon-maskable-512', 512, full, 0.1],
  ['apple-touch-icon', 180, full, 0],
]) {
  await page.setViewportSize({ width: size, height: size });
  const pad = size * inset;
  await page.setContent(
    `<style>body{margin:0;background:${inset ? '#17513e' : 'transparent'}}svg{display:block;margin:${pad}px;width:${size - 2 * pad}px}</style>${art}`,
  );
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await browser.close();
