// Build a static copy (rules mode in the browser, no server, no keys) into dist/.
// Deploy dist/ to GitHub Pages or Vercel as a static site.
import { cp, rm, mkdir } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await cp('engine', 'dist/engine', { recursive: true });
await cp('data', 'dist/data', { recursive: true });
console.log('dist/ ready: open with any static server, e.g. `npx serve dist`');
