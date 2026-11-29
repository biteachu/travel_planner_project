import json,subprocess,wave,math
from pathlib import Path
ff='node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe'
rows=json.loads(Path('video/narration-script.json').read_text(encoding='utf-8'))
rate=24000; frame=10; total=55*rate; pcm=bytearray(total*2)
for row in rows:
 path=Path('video/public/narration')/(row['id']+'.wav')
 subprocess.run([ff,'-v','error','-i',f"video/public/narration/{row['id']}.mp3",'-af','atempo=1.03','-ar',str(rate),'-ac','1','-c:a','pcm_s16le','-y',str(path)],check=True)
 with wave.open(str(path),'rb') as w:data=w.readframes(w.getnframes())
 row['startFrame']=frame;row['frames']=math.ceil(len(data)/2/rate*30)+4
 row['caption']=row['text'].replace('에이아이가','AI가').replace('에이치티엠엘','HTML').replace('클로드','Claude')
 start=round(frame/30*rate)*2;pcm[start:start+len(data)]=data
 frame+=row['frames']
assert len(pcm)==total*2,(frame,len(pcm))
with wave.open('video/public/narration/full-55s.wav','wb') as w:
 w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate);w.writeframes(pcm)
Path('video/narration-timeline.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
print('Narration end frame',frame,'video 1650')
