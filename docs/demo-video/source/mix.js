const { execFileSync } = require('child_process'); const FF = require('ffmpeg-static');
const scenes = [['s01',0,1.2],['s02',5.5,.5],['s03',10.0,.5],['s04',17.2,.5],['s05',27.0,.5],['s06',33.0,.5],['s07',40.0,.5],['s08',47.4,.5],
 ['s09a',54.0,.4],['s09b',58.4,.3],['s09c',65.6,.3],['s10',69.2,.3],['s11',78.0,.6],['s12',86.5,.5],['s13',92.5,.5],['s14',99.3,.5],
 ['s15',104.3,.5],['s16',112.3,.6],['s17',117.8,.6]];
const args = ['-y'];
for (const [id] of scenes) args.push('-i', `vo/${id}.mp3`);
args.push('-i', 'music.wav');
let f = '';
scenes.forEach(([id, s, o], i) => { const ms = Math.round((s + o) * 1000); f += `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}];`; });
f += scenes.map((_, i) => `[v${i}]`).join('') + `amix=inputs=${scenes.length}:normalize=0,apad=whole_dur=130[voice];`;
f += `[voice]asplit=2[vo1][vo2];`;
f += `[${scenes.length}:a]volume=0.55[mus];`;
f += `[mus][vo1]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=500[duck];`;
f += `[duck][vo2]amix=inputs=2:normalize=0,atrim=0:130,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[out]`;
args.push('-filter_complex', f, '-map', '[out]', '-ac', '2', '-ar', '44100', '-c:a', 'pcm_s16le', 'mix.wav');
execFileSync(FF, args, { stdio: ['ignore', 'ignore', 'inherit'] });
const v = execFileSync(FF, ['-i', 'mix.wav', '-af', 'volumedetect', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
console.log('mixed');
