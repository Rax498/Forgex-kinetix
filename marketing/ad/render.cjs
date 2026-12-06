// Renders ad.html frame by frame (deterministic render(t)) to frames/f00000.jpg at 1080x1920, then
// mixes the voice lines at their scene starts and encodes kinetix-ad.mp4 with ffmpeg.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const FF = require('ffmpeg-static');
const FPS = 24;
const dir = __dirname;
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9335', '--hide-scrollbars', `--user-data-dir=${path.join(dir, 'chrome-render')}`, 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let target;
  for (let i = 0; i < 50 && !target; i++) { try { target = (await (await fetch('http://127.0.0.1:9335/json')).json()).find((t) => t.type === 'page'); } catch {} await sleep(200); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.on('open', r));
  let id = 0; const pending = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await call('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 2, mobile: false });
  await call('Page.navigate', { url: require('url').pathToFileURL(path.join(dir, 'ad.html')).href + '?render' });
  await sleep(2500);
  const info = (await call('Runtime.evaluate', { expression: 'JSON.stringify({total: TOTAL, timing: TIMING})', returnByValue: true })).result.result.value;
  const { total, timing } = JSON.parse(info);
  const n = Math.ceil(total * FPS);
  for (let f = 0; f < n; f++) {
    await call('Runtime.evaluate', { expression: `render(${(f / FPS).toFixed(4)})` });
    const shot = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    fs.writeFileSync(path.join(dir, 'frames', `f${String(f).padStart(5, '0')}.jpg`), Buffer.from(shot.result.data, 'base64'));
    if (f % 240 === 0) console.log(`frame ${f}/${n}`);
  }
  chrome.kill();
  // Voice: each line trimmed to its speech and placed at its scene start (+0.15 s).
  const LEAD = [0, 0, 0.26, 0, 0, 0, 0.25, 0.26, 0.25, 0.27];
  const inputs = timing.START.flatMap((_, i) => ['-i', path.join(dir, 'voice', `line${i}.mp3`)]);
  const parts = timing.START.map((s, i) => `[${i + 1}:a]atrim=start=${LEAD[i]}:end=${(LEAD[i] + timing.SPEECH[i] + 0.1).toFixed(2)},asetpts=PTS-STARTPTS,adelay=${Math.round((s + 0.15) * 1000)}:all=1[a${i}]`);
  const mix = `${parts.join(';')};${timing.START.map((_, i) => `[a${i}]`).join('')}amix=inputs=${timing.START.length}:normalize=0,volume=1.6[aout]`;
  execFileSync(FF, ['-y', '-framerate', String(FPS), '-i', path.join(dir, 'frames', 'f%05d.jpg'), ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[aout]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '160k', '-t', total.toFixed(2), path.join(dir, 'kinetix-ad.mp4')], { stdio: 'inherit' });
  console.log('done', total.toFixed(1), 's');
  process.exit(0);
})().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
