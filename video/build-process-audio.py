"""Generate public narration (Edge TTS), assemble audio and frame-aligned subtitles."""
import asyncio, array, json, math, subprocess, wave
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
VIDEO = ROOT / 'video'
OUT = VIDEO / 'public/process/audio'
FFMPEG = ROOT / 'node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe'
rows = json.loads((VIDEO/'process-script.json').read_text(encoding='utf-8'))
CACHE = OUT / 'manifest.json'
cached = json.loads(CACHE.read_text(encoding='utf-8')) if CACHE.exists() else {}

async def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    for i, row in enumerate(rows):
        path = OUT / f'{i:02}.mp3'
        if not path.exists() or cached.get(str(i)) != row['text']:
            await edge_tts.Communicate(row['text'], 'ko-KR-SunHiNeural', rate='+8%').save(str(path))
            cached[str(i)] = row['text']
            CACHE.write_text(json.dumps(cached,ensure_ascii=False,indent=2),encoding='utf-8')
        print(f'Voice {i+1}/{len(rows)}', flush=True)

asyncio.run(generate())
pcm = bytearray(24000)  # 0.5 seconds, 24kHz mono 16bit
timeline = []
for i, row in enumerate(rows):
    temp = VIDEO/'out/검수/process-audio-temp.wav'
    subprocess.run([str(FFMPEG), '-v', 'error', '-i', str(OUT/f'{i:02}.mp3'), '-af', 'atempo=1.14', '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', '-y', str(temp)], check=True)
    with wave.open(str(temp),'rb') as w:
        raw = w.readframes(w.getnframes())
    start = len(pcm)//1600  # 800 samples per 30fps frame
    frames = math.ceil(len(raw)/1600)
    timeline.append({**row, 'startFrame':start, 'frames':frames})
    pcm.extend(raw)
    pcm.extend(bytes(frames*1600-len(raw)))
    pcm.extend(bytes(12*1600))
pcm.extend(bytes(18*1600))
totalFrames = len(pcm)//1600
assert 120*30 <= totalFrames <= 180*30, f'Adjust script/rate: {totalFrames/30:.2f}s'
with wave.open(str(OUT/'full.wav'), 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(pcm)
(VIDEO/'process-timeline.json').write_text(json.dumps({'totalFrames':totalFrames,'clips':timeline}, ensure_ascii=False, indent=2),encoding='utf-8')
def stamp(frame):
    ms=round(frame/30*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
srt='\n\n'.join(f"{i+1}\n{stamp(r['startFrame'])} --> {stamp(r['startFrame']+r['frames'])}\n{r['text']}" for i,r in enumerate(timeline))+'\n'
(VIDEO/'out/검수/process-narrated.srt').write_text(srt,encoding='utf-8')
samples=array.array('h',pcm)
print(json.dumps({'seconds':totalFrames/30,'frames':totalFrames,'peak':max(abs(x) for x in samples),'clipped':sum(abs(x)>=32767 for x in samples)}),flush=True)
temp.unlink(missing_ok=True)

