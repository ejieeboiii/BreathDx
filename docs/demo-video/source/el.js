// Small ElevenLabs helper: reads the key from the user's private file, never prints it.
const fs = require('fs');
const KEY = fs.readFileSync('C:/Users/Kian/BreathDx-signing/elevenlabs-key.txt', 'utf8').replace(/^\uFEFF/, '').trim();
const API = 'https://api.elevenlabs.io';
async function call(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { 'xi-api-key': KEY, ...(opts.headers || {}) } });
  return r;
}
module.exports = { call, keyLength: KEY.length };
if (require.main === module) (async () => {
  console.log('key file read, length', KEY.length, '(not shown)');
  const v = await call('/v1/voices');
  console.log('voices status', v.status);
  if (v.ok) {
    const j = await v.json();
    for (const x of j.voices) console.log([x.voice_id, x.name, x.labels && x.labels.gender, x.labels && x.labels.accent, x.labels && (x.labels.descriptive || x.labels.description), x.labels && x.labels.use_case, x.category].join(' | '));
  } else console.log((await v.text()).slice(0, 300));
  const u = await call('/v1/user/subscription');
  console.log('subscription status', u.status);
  if (u.ok) { const s = await u.json(); console.log('tier', s.tier, 'used', s.character_count, 'of', s.character_limit); }
})();
