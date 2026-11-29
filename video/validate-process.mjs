import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const read=(p)=>fs.readFileSync(p,'utf8');
const assets=JSON.parse(read('video/process-assets.json'));
for(const a of assets){
  for(const p of [a.source,`video/public/${a.local}`]){
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),a.sha256,p);
  }
}
const timeline=JSON.parse(read('video/process-timeline.json'));
const script=JSON.parse(read('video/process-script.json'));
assert.equal(timeline.clips.length,script.length);
assert(timeline.totalFrames>=3600&&timeline.totalFrames<=5400);
let end=0;
timeline.clips.forEach((c,i)=>{
  assert.equal(c.text,script[i].text);
  assert.equal(c.scene,script[i].scene);
  assert(c.startFrame>=end&&c.frames>0);
  end=c.startFrame+c.frames;
});
assert(end<=timeline.totalFrames);
const component=read('video/process-narrated.tsx');
const requests=read('docs/process/prompts.md')+read('docs/process/guidebook-readability.md');
const quotes=[...component.matchAll(/quote:\s*"([^"]+)"/g)].map(m=>m[1]);
assert.equal(quotes.length,4);
quotes.forEach(q=>assert(requests.includes(q),`Quote not in actual request: ${q}`));
assert(fs.existsSync('video/public/process/audio/full.wav'));
console.log(`Verified ${assets.length} original image hashes, ${quotes.length} actual request excerpts, ${script.length} timed narration clips; ${timeline.totalFrames/30}s.`);
