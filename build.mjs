// Makes dist/DeepSpaceSim.html, one file that opens in a browser without a server, and dist/server.mjs, the game server for playing together.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const same = { bundle: true, minify: true, write: false, loader: { '.json': 'json' }, logLevel: 'warning', legalComments: 'none' };
const [page, server] = await Promise.all([build({ ...same, entryPoints: ['src/main.js'], format: 'iife', target: 'es2022' }), build({ ...same, entryPoints: ['server/server.js'], format: 'esm', platform: 'node', target: 'node20' })]);
const js = page.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('src/index.html', 'utf8').replace('/*STYLE*/', () => readFileSync('src/style.css', 'utf8')).replace('/*SCRIPT*/', () => js);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/DeepSpaceSim.html', html); writeFileSync('dist/server.mjs', server.outputFiles[0].text); console.log('dist/DeepSpaceSim.html', (html.length / 1e6).toFixed(1), 'MB, dist/server.mjs', (server.outputFiles[0].text.length / 1e6).toFixed(1), 'MB');
