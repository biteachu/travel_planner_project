# 여행의 결 — 한국어 내레이션 트레일러

코드: `video/trailer-narrated.tsx` · 구성 ID: `TravelTrailerNarrated55`

출력: `video/out/제출본/travel-trailer-narrated-55s.mp4` (Git 포함)

55초, 1920×1080, 30fps, H.264 영상과 AAC 한국어 내레이션. 자막은 영상에 포함되며 별도 `video/out/검수/travel-trailer-narrated-55s.srt`도 보관한다. 배경음악은 사용하지 않았다. 55초 버전을 최종본으로 사용한다. 이전 무음 60초 버전 전용 파일은 사용자 요청으로 삭제했으며, 55초 재편집에 필요한 공용 소재와 과정 영상 작업은 보존했다.

## 구성

| 대략적인 구간 | 내용 |
|---|---|
| 0–8초 | 자유여행을 직접 계획하는 사람과 앱의 가치 소개 |
| 8–16초 | 여행 조건·취향 입력 및 AI 조사·계획 제안 |
| 16–22초 | 실제 여행책의 일정·장소 해설·맛집 후보 |
| 22–30초 | 지도 핀과 방문 순서, 길찾기 |
| 30–35초 | 직접 일정 수정과 고정 |
| 35–41초 | 지출별 참여자 정산 |
| 41–47초 | 계정 보관과 HTML 여행책 |
| 47–55초 | 키 없는 도쿄 예시 체험, 신규 생성의 API 키·요금 조건 |

정확한 장면별 시작 프레임과 내레이션·자막은 `narration-timeline.json`에 있다. 첫 음성은 10프레임에서 시작하며 마지막 구간은 1634프레임 이내에 끝난다.

## 화면과 음성 소재

- 기존 실제 앱 캡처(home-desktop, preferences, editor, trailer/route, trailer/ledger)를 확대·이동하여 사용했다. 서로 다른 공개·시연 여행의 기능 소개이며 하나의 여행을 생성하는 녹화가 아니다.
- 여행책은 실제 `Guidebook` 컴포넌트와 공개 `tokyo-example.json`을 Remotion 안에서 렌더했다. 영상용 CSS로 표지·목차를 숨기고 해당 내용을 확대했다.
- 사진의 원본 URL·저자·라이선스는 `photo-assets.json`에 보관한다. 사용한 시노바즈 사진의 저자와 CC BY 3.0 표기를 영상에 넣었다. 지도 출처는 원래 캡처에 남아 있다.
- 내레이션: Microsoft Edge 온라인 TTS의 `ko-KR-SunHiNeural`, edge-tts 7.3.1. 공개 소개 대본만 전송했다. 유료 생성 API는 호출하지 않았다.
- 대본은 `narration-script.json`; 생성 스크립트는 `generate-narration.py`, 합성은 `assemble-narration.py`. MP3를 1.03배 속도로 조정하여 구간 사이 간격을 포함한 WAV를 만든다.
- 글꼴은 기존 Pretendard이며 라이선스는 `public/fonts/LICENSE.txt`에 있다.

## 재현

저장된 음성을 사용한 렌더에는 TTS 설치나 네트워크 음성 생성이 필요 없다.

```powershell
npm run video:typecheck
npx remotion render video/trailer-narrated.tsx TravelTrailerNarrated55 video/out/제출본/travel-trailer-narrated-55s.mp4 --public-dir=video/public --concurrency=2 --browser-executable="C:\Program Files\Google\Chrome\Application\chrome.exe" --codec=h264 --crf=18 --disallow-parallel-encoding
```

음성을 다시 만들 때는 edge-tts가 설치된 Python으로 `video/generate-narration.py`를 실행한 후 `video/assemble-narration.py`를 실행한다. 새 음성의 길이에 따라 타임라인과 자막 파일을 재검토해야 한다.

[Remotion 공식 렌더 안내](https://www.remotion.dev/docs/cli/render) · [edge-tts 프로젝트](https://github.com/rany2/edge-tts)

## 검수와 한계 — 2026-11-29

- 영상은 1,650프레임으로 55.000초이며, AAC 패킷 단위 때문에 MP4 컨테이너는 약 55.019초다.
- 영상 전체 디코딩 및 오디오 추출 검사 통과. 8개 내레이션 구간에 음성이 들어 있으며 추출한 모노 오디오 기준 peak -6.24 dBFS, RMS -20.52 dBFS, 클리핑 0샘플이었다.
- 실제 대표 프레임을 열어 입력, 여행책, 지도, 편집, 정산, 저장, 마지막 안내와 자막을 확인했다. 지도 설명의 줄바꿈과 여행책 탭 가림을 수정했다.
- `npm run video:typecheck`와 `git diff --check` 통과.
- 이 환경은 음성 입력 청취를 지원하지 않아 발음·억양의 자연스러움을 직접 청취 검수하지는 못했다. 로컬 자동 전사도 Windows DLL 실행 정책으로 사용할 수 없어 전사 검증을 완료했다고 주장하지 않는다. 음성 검수는 트랙·길이·파형·음량과 코드상의 장면 배치 검사 범위다.
- 커밋·푸시·과정 영상·패들릿 제출은 이번 변경에 포함하지 않는다.


## 제출 정리

사용자 요청에 따라 최종 영상 코드·소재와 MP4 두 편을 Git 추적 대상에 포함했다. 위 검수 기록의 미커밋·미푸시 표기는 제작 직후의 상태이며, 이후 제출 정리 커밋으로 보존한다. 노션·패들릿 업로드는 별도다.
