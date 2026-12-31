// Baut DesertConvoy.zip zum Weitergeben und zieht die Anleitung im README nach. Aufruf: npm run zip [-- ziel.zip]
import { execFileSync } from 'node:child_process'; import { copyFileSync, cpSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
import { alsMarkdown, alsText, ZIP } from '../src/ui/anleitung.js'; import { CONTROLS } from '../src/ui/texts.js';
const W = fileURLToPath(new URL('..', import.meta.url)), ziel = resolve(process.argv[2] || ZIP), T = mkdtempSync(join(tmpdir(), 'dcbv-zip-')), D = join(T, 'DesertConvoy'); mkdirSync(D);
const R = join(W, 'README.md'), alt = readFileSync(R, 'utf8'), neu = alt.replace(/(<!-- anleitung -->\n)[\s\S]*?(\n<!-- \/anleitung -->)/, (_, a, b) => a + alsMarkdown() + b); if (neu !== alt) writeFileSync(R, neu);
execFileSync(process.execPath, [join(W, 'tools/einzeldatei.mjs'), join(D, 'DesertConvoy.html')], { cwd: W, stdio: 'inherit' });
writeFileSync(join(D, 'ANLEITUNG.txt'), '\ufeff' + alsText(CONTROLS)); cpSync(join(W, 'server'), join(D, 'server'), { recursive: true }); copyFileSync(join(W, 'docs/QUELLEN.md'), join(D, 'QUELLEN.txt'));
for (const f of ['Start-Mac.command', 'start-linux.sh', 'Start-Windows.bat']) { const t = readFileSync(join(W, f), 'utf8').replace(/\r\n/g, '\n'); writeFileSync(join(D, f), f.endsWith('.bat') ? t.replace(/\n/g, '\r\n') : t); chmodSync(join(D, f), 0o755); }
rmSync(ziel, { force: true }); execFileSync('zip', ['-r', '-9', '-X', '-q', ziel, 'DesertConvoy'], { cwd: T }); rmSync(T, { recursive: true, force: true }); console.log(`${ziel}: ${(statSync(ziel).size / 1e6).toFixed(1)} MB`);
