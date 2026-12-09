// Composes a soft, royalty-free ambient tech track (130 s) with the Web Audio API in headless Chrome.
const { chromium } = require('C:/Users/Kian/AppData/Local/Temp/claude/s/913203512398/scratchpad/shots/node_modules/playwright-core');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage();
  const b64 = await p.evaluate(async () => {
    const SR = 44100, LEN = 130, ctx = new OfflineAudioContext(2, SR * LEN, SR);
    const master = ctx.createGain(); master.gain.value = 0.9;
    // gentle stereo delay for space
    const dl = ctx.createDelay(1.0); dl.delayTime.value = 0.45; const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.35; dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(master); lp.connect(dl);
    master.connect(ctx.destination);
    master.gain.setValueAtTime(0, 0); master.gain.linearRampToValueAtTime(0.9, 2.5);
    master.gain.setValueAtTime(0.9, LEN - 6); master.gain.linearRampToValueAtTime(0, LEN - 0.2);
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const BPM = 100, beat = 60 / BPM, bar = beat * 4;
    // Cmaj9 – Am9 – Fmaj9 – G6 (2 bars each)
    const chords = [[48, 55, 59, 62, 64], [45, 52, 55, 59, 64], [41, 48, 52, 55, 60], [43, 50, 55, 59, 64]];
    const pad = (m, t, d, v) => {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = det;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 1.4); g.gain.setValueAtTime(v, t + d - 1.2); g.gain.linearRampToValueAtTime(0, t + d + 0.6);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.7);
      }
    };
    const pluck = (m, t, v) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m);
      const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = hz(m) * 2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      const g2 = ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(g);
      o.connect(g); g.connect(lp); o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1);
    };
    const bass = (m, t, d, v) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m - 12);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.05);
    };
    let t = 0, i = 0;
    while (t < LEN - 4) {
      const ch = chords[i % 4], d = bar * 2;
      for (const m of ch) pad(m + 12, t, d, 0.022);
      const section = t < 9 ? 0 : t < 112 ? 1 : 2;           // intro / main / outro
      if (section >= 1) for (let k = 0; k < 16; k++) {        // eighth-note arpeggio
        const n = [ch[1], ch[2], ch[3], ch[4], ch[3], ch[2], ch[4], ch[3]][k % 8] + 12;
        pluck(n, t + k * beat / 2, k % 4 === 0 ? 0.06 : 0.04);
      }
      if (section === 1) for (let k = 0; k < 8; k++) bass(ch[0], t + k * beat, beat * 0.9, k % 2 ? 0.10 : 0.16);
      t += d; i++;
    }
    const buf = await ctx.startRendering();
    // 16-bit stereo WAV
    const n = buf.length, out = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o, s) => { for (let k = 0; k < s.length; k++) out.setUint8(o + k, s.charCodeAt(k)); };
    w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
    out.setUint32(24, SR, true); out.setUint32(28, SR * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let k = 0; k < n; k++) { out.setInt16(44 + k * 4, Math.max(-1, Math.min(1, L[k])) * 32767, true); out.setInt16(46 + k * 4, Math.max(-1, Math.min(1, R[k])) * 32767, true); }
    const bytes = new Uint8Array(out.buffer); let s = '';
    for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
    return btoa(s);
  });
  fs.writeFileSync('music.wav', Buffer.from(b64, 'base64')); console.log('music.wav', fs.statSync('music.wav').size);
  await b.close();
})();
