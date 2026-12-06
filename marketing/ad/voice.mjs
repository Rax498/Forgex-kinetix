// One MP3 per line of script.json (Edge neural voice, no key). Usage: node voice.mjs [voice]
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { createWriteStream, readFileSync } from 'node:fs';
const lines = JSON.parse(readFileSync('script.json', 'utf8'));
const voice = process.argv[2] || 'en-IN-NeerjaNeural';
// Delivery per line: slower for the problem, brighter for the product, calm close.
const rate = ['-8%', '-6%', '+0%', '+4%', '+6%', '+6%', '+2%', '+0%', '+2%', '-8%'];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&apos;').replace(/"/g, '&quot;');
const ONLY = process.argv[3] ? process.argv[3].split(",").map(Number) : null;
for (let i = 0; i < lines.length; i++) {
  if (ONLY && !ONLY.includes(i)) continue;
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(esc(lines[i]), { rate: rate[i] ?? '+0%' });
  await new Promise((res) => { const o = createWriteStream(`voice/line${i}.mp3`); audioStream.pipe(o); o.on('finish', res); });
}
console.log('voice', voice, lines.length, 'lines');
