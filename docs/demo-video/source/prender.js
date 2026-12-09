// Parallel renderer: W browser pages render frame ranges to segments, then concat + audio.
const { chromium } = require('C:/Users/Kian/AppData/Local/Temp/claude/s/913203512398/scratchpad/shots/node_modules/playwright-core');
const { spawn, execFileSync } = require('child_process'); const FF = require('ffmpeg-static'); const path = require('path'); const fs = require('fs');
const FPS = 30, TOTAL = Number(process.env.TOTAL || 130), W = Number(process.env.WORKERS || 6), OUT = process.argv[2] || 'BreathDx-Demo-Video.mp4';
const N = Math.round(FPS * TOTAL);
async function worker(b, k, from, to) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto(require('url').pathToFileURL(path.resolve('promo.html')).href);
  await p.evaluate(() => window.ready);
  const seg = `seg${k}.mp4`;
  const ff = spawn(FF, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), seg], { stdio: ['pipe', 'ignore', 'ignore'] });
  for (let i = from; i < to; i++) {
    await p.evaluate((t) => window.seek(t), i / FPS);
    const jpg = await p.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    if ((i - from) % 150 === 0) console.log(`w${k}: ${i - from}/${to - from}`);
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await p.close();
  return seg;
}
(async () => {
  const t0 = Date.now(); const per = Math.ceil(N / W); const b = await chromium.launch({ channel: 'chrome', headless: true });
  const segs = await Promise.all([...Array(W)].map((_, k) => worker(b, k, k * per, Math.min(N, (k + 1) * per))));
  await b.close();
  fs.writeFileSync('segs.txt', segs.map((s) => `file '${s}'`).join('\n'));
  execFileSync(FF, ['-y', '-f', 'concat', '-safe', '0', '-i', 'segs.txt', '-i', 'mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', OUT], { stdio: 'ignore' });
  console.log('done', OUT, ((Date.now() - t0) / 1000).toFixed(0) + 's');
})();
