import asyncio, json
from pathlib import Path
import edge_tts

SCRIPT = [
 ('intro', '자유여행, 어디부터 계획할지 막막한가요? 여행의 결은 나만의 여행책을 만드는 앱입니다.'),
 ('input', '여행지와 기간, 취향과 예산을 알려주세요. 여러 역할의 에이아이가 장소를 조사하고 계획을 제안합니다.'),
 ('itinerary', '날짜별 일정과 이동 순서를 살펴보고, 장소 설명과 맛집 후보도 함께 확인하세요.'),
 ('map', '지도에서는 번호 핀으로 방문 순서를 봅니다. 길찾기 링크로 다음 장소도 확인할 수 있어요.'),
 ('edit', '마음에 들지 않는 일정은 직접 수정하고, 중요한 일정은 고정해 두세요.'),
 ('ledger', '여행 중 쓴 돈을 기록하면, 함께 쓴 사람끼리 나눌 금액도 정리해 줍니다.'),
 ('save', '여행책은 계정에 보관하거나, 에이치티엠엘 파일로 내려받아 여행 중에 펼쳐볼 수 있어요.'),
 ('closing', '여행의 결. 키 없이 도쿄 예시부터 만나보세요. 새 여행 생성에는 개인 클로드 키가 필요합니다.'),
]
async def main():
 out=Path('video/public/narration');out.mkdir(parents=True,exist_ok=True)
 for key,text in SCRIPT:
  await edge_tts.Communicate(text,'ko-KR-SunHiNeural',rate='+10%').save(str(out/f'{key}.mp3'))
  print(key,flush=True)
 Path('video/narration-script.json').write_text(json.dumps([{'id':k,'text':t} for k,t in SCRIPT],ensure_ascii=False,indent=2),encoding='utf-8')
asyncio.run(main())
