// Renders promo.html to an MP4 frame-by-frame (deterministic, no dropped frames).
// Usage: node render.mjs [--vertical] [--fps 30] [--out file.mp4] [--stills 1,4,7]
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
// ffmpeg: $FFMPEG_PATH, else local ./ffmpeg-bin, else system ffmpeg
const ffmpegPath = process.env.FFMPEG_PATH || (existsSync(path.join(dir, 'ffmpeg-bin')) ? path.join(dir, 'ffmpeg-bin') : 'ffmpeg');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const FPS = Number(arg('fps', 30));
const VERTICAL = process.argv.includes('--vertical');
const [WIDTH, HEIGHT] = VERTICAL ? [1080, 1920] : [1920, 1080];
const OUT = path.resolve(dir, arg('out', VERTICAL ? 'plete-promo-15s-vertical.mp4' : 'plete-promo-15s.mp4'));
const STILLS = arg('stills', null);
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(dir, 'promo.html')).href + (VERTICAL ? '?render&vertical' : '?render'), { waitUntil: 'load', timeout: 60000 });
await page.evaluate(() => document.fonts.ready.then(() => true));
// Warm-up: show every scene once so all font faces/glyphs get loaded before capture.
await page.evaluate(async () => {
  for (let t = 0; t < window.DURATION; t += 0.5) window.render(t);
  await document.fonts.ready;
  await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
  await new Promise((r) => setTimeout(r, 300));
});
console.log('page ready');
const duration = await page.evaluate(() => window.DURATION);

if (STILLS) {
  for (const s of STILLS.split(',').map(Number)) {
    await page.evaluate((t) => window.render(t), s);
    await page.screenshot({ path: path.join(dir, `still-${s}.png`) });
  }
  await browser.close();
  process.exit(0);
}

const ff = spawn(ffmpegPath, [
  '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT,
], { stdio: ['pipe', 'ignore', 'inherit'] });

const total = Math.round(duration * FPS);
for (let f = 0; f < total; f++) {
  await page.evaluate((t) => window.render(t), f / FPS);
  const buf = await page.screenshot({ type: 'png' });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  if (f % 30 === 0) console.log(`frame ${f}/${total}`);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await browser.close();
console.log(`\nDone → ${OUT}`);
