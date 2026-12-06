// Renders frames [from, to) of ad.html to frames/ with its own headless Chrome. Usage: node renderpart.cjs from to port
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const [from, to, port] = process.argv.slice(2).map(Number);
const FPS = 24;
const dir = __dirname;
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--hide-scrollbars', `--user-data-dir=${path.join(dir, 'chrome-' + port)}`, 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} await sleep(200); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.on('open', r));
  let id = 0; const pending = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await call('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 2, mobile: false });
  await call('Page.navigate', { url: require('url').pathToFileURL(path.join(dir, 'ad.html')).href + '?render' });
  await sleep(2500);
  const total = (await call('Runtime.evaluate', { expression: 'TOTAL', returnByValue: true })).result.result.value;
  const end = Math.min(to, Math.ceil(total * FPS));
  for (let f = from; f < end; f++) {
    await call('Runtime.evaluate', { expression: `render(${(f / FPS).toFixed(4)})` });
    const shot = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    fs.writeFileSync(path.join(dir, 'frames', `f${String(f).padStart(5, '0')}.jpg`), Buffer.from(shot.result.data, 'base64'));
  }
  chrome.kill();
  console.log(`part ${from}-${end} done`);
  process.exit(0);
})().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
