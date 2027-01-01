// Makes dist/site for GitHub Pages: the page to choose a game, a folder for each game, and the licenses of the two libraries inside them.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist/site', { recursive: true }); copyFileSync('dist/index.html', 'dist/site/index.html');
for (const g of ['2019', '2023']) if (existsSync(`dist/${g}.html`)) { mkdirSync(`dist/site/${g}`, { recursive: true }); copyFileSync(`dist/${g}.html`, `dist/site/${g}/index.html`); }
writeFileSync('dist/site/licenses.txt', ['three', '@dimforge/rapier3d-compat'].map(n => { for (const f of ['LICENSE', 'LICENSE.md', 'LICENSE.txt']) try { return `${n}\n\n${readFileSync(`node_modules/${n}/${f}`, 'utf8')}`; } catch { /* the next name */ } const p = JSON.parse(readFileSync(`node_modules/${n}/package.json`, 'utf8')); return `${n} ${p.version}, license ${p.license}\n`; }).join('\n\n'));
