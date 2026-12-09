const fs = require('fs'); const { call } = require('./el');
const VOICE = 'hpp4J3VqNfWAUOO0d1Us'; // Bella - Professional, Bright, Warm
const lines = JSON.parse(fs.readFileSync('lines.json', 'utf8'));
const only = process.argv.slice(2);
(async () => {
  for (let i = 0; i < lines.length; i++) {
    const [id, text] = lines[i];
    if (only.length && !only.includes(id)) continue;
    if (!only.length && fs.existsSync(`vo/${id}.mp3`)) { console.log('skip', id); continue; }
    const body = { text, model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true },
      previous_text: i ? lines[i - 1][1] : undefined, next_text: lines[i + 1] ? lines[i + 1][1] : undefined };
    const r = await call(`/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { console.log('FAIL', id, r.status, (await r.text()).slice(0, 300)); process.exit(1); }
    fs.writeFileSync(`vo/${id}.mp3`, Buffer.from(await r.arrayBuffer()));
    console.log('ok', id, text.length, 'chars');
  }
})();
