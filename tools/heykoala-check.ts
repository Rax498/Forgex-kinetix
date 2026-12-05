// Checks the Hey Koala API key: asks /webCall for a token. Does not start a call.
// Usage: npx tsx tools/heykoala-check.ts
import '../apps/server/src/config'; // loads .env

const key = process.env.HEYKOALA_API_KEY;
if (!key) {
  console.error('HEYKOALA_API_KEY is not set in .env');
  process.exit(1);
}

const t0 = Date.now();
const res = await fetch('https://worker.heykoala.ai/webCall', {
  method: 'POST',
  headers: { accept: '*/*', 'X-API-Key': key, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    participant_name: 'host',
    participant_identity: `check-${Date.now()}`,
    // Not called unless a call actually starts; the real webhook comes with the tunnel (task 0).
    webhook_url: process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL}/api/voice/config` : 'https://example.com/webhook',
    metadata: { check: true },
    noise_cancellation: true,
    noise_cancellation_provider: 'krisp_viva',
    noise_cancellation_level: 75,
  }),
});
const ms = Date.now() - t0;
const text = await res.text();
if (!res.ok) {
  console.error(`FAILED: HTTP ${res.status} after ${ms} ms\n${text.slice(0, 500)}`);
  process.exit(1);
}
const body = JSON.parse(text);
console.log(`OK in ${ms} ms: room=${body.room_name} agent=${body.agent_name} token=${String(body.token).slice(0, 12)}…`);
