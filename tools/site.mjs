// Makes dist/site for GitHub Pages: the page, and the licenses of the two libraries inside it.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist/site', { recursive: true }); copyFileSync('dist/DeepSpaceSim.html', 'dist/site/index.html');
writeFileSync('dist/site/licenses.txt', ['three', '@dimforge/rapier3d-compat'].map(n => { for (const f of ['LICENSE', 'LICENSE.md', 'LICENSE.txt']) try { return `${n}\n\n${readFileSync(`node_modules/${n}/${f}`, 'utf8')}`; } catch { /* the next name */ } const p = JSON.parse(readFileSync(`node_modules/${n}/package.json`, 'utf8')); return `${n} ${p.version}, license ${p.license}\n`; }).join('\n\n'));
