// Builds voice.wav: each line trimmed to its speech and placed at its scene start; then puts it on the video.
const { execFileSync } = require('child_process');
const FF = require('ffmpeg-static');
const SPEECH = [9.39, 7.91, 4.67, 6.63, 5.9, 6.03, 7.04, 4.19, 4.1, 3.18];
const LEAD = [0, 0, 0.26, 0, 0, 0, 0.25, 0.26, 0.25, 0.27];
const GAP = 0.4;
const DUR = SPEECH.map((d, i) => d + GAP + (i === SPEECH.length - 1 ? 1.8 : 0));
const START = DUR.map((_, i) => DUR.slice(0, i).reduce((a, b) => a + b, 0));
const inputs = SPEECH.flatMap((_, i) => ['-i', `voice/line${i}.mp3`]);
const parts = SPEECH.map((d, i) => `[${i}:a]atrim=start=${LEAD[i]}:end=${(LEAD[i] + d + 0.1).toFixed(2)},asetpts=PTS-STARTPTS,adelay=${Math.round((START[i] + 0.15) * 1000)}:all=1[a${i}]`);
const mix = `${parts.join(';')};${SPEECH.map((_, i) => `[a${i}]`).join('')}amix=inputs=${SPEECH.length}:normalize=0:duration=longest[aout]`;
execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', mix, '-map', '[aout]', '-ar', '48000', 'voice.wav'], { stdio: 'inherit' });
execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', 'kinetix-ad.mp4', '-i', 'voice.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', 'kinetix-ad-voiced.mp4'], { stdio: 'inherit' });
console.log('ok');
