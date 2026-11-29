# 여행의 결 — 만든 과정 소개

최종 파일: [travel-process-narrated.mp4](out/제출본/travel-process-narrated.mp4)

코드: `process-narrated.tsx` · 구성 ID: `TravelProcessNarrated`

## 구성과 자료 선택

사용자 요청에 따라 Remotion, 한국어 내레이션, 자막, 수정 전후 나란히 비교를 사용한다. 트레일러와 같은 흰색·파랑·Pretendard를 유지한다. 전체 커밋을 빠르게 훑는 구성보다 실제 요청과 이유를 읽을 시간을 확보하기 위해 네 사례를 선택했다. 정지 캡처의 확대·이동이며 실시간 조작 녹화가 아니다.

| 시간(대략) | 내용 | 실제 자료 |
|---|---|---|
| 0:00–0:16 | 앱과 과정 영상 소개 | CHECKLIST.md, 실제 요청 기록 |
| 0:16–0:47 | 색상: 크림·청록 → 흰색·파랑·잉크·라임 | screenshots/original-initial → screenshots/35-879e294 |
| 0:47–1:09 | 글꼴: 기본 글꼴 → Pretendard | docs/process/before와 after의 guidebook-desktop.png |
| 1:09–1:40 | 첫 화면: 특정 여행지 표지 → 세계 여행 사진 | docs/process/world-home의 before-1440.png, after-1440.png |
| 1:40–2:12 | 모바일: 도구 우선 → 목차·여행책 우선 | screenshots/2026-11-29-reader의 전후 PNG |
| 2:12–2:37 | 체크리스트·실제 요청·검증 범위 | CHECKLIST.md, prompts.md, account-conflict-protection.md |
| 2:37–2:52 | 사용자의 요청과 판단으로 개선한 과정 | 앞선 네 사례 정리 |

정확한 길이는 171.8초, 30fps의 5,154프레임이다. 자막과 음성은 `process-timeline.json`의 22개 구간에 맞춘다. 영상 자체에 자막이 있으며 별도 SRT는 `out/검수/process-narrated.srt`에 있다.

## 근거를 표현한 방식

- 색상·글꼴·첫 화면 요청은 `docs/process/prompts.md`의 실제 사용자 문장을 발췌했다. 색상 수정 후 캡처는 당시 촬영본이 아니라 879e294 소스의 사후 재현임을 화면과 음성에서 명시했다.
- 모바일 인용은 `docs/process/guidebook-readability.md`의 가독성 요청이다. 해당 문장이 모바일 배치에 대한 직접 지시인 것처럼 표현하지 않고, 후속 읽기 화면 개선으로 구분했다. 같은 히로시마 예시를 사용한 전후 비교임은 `reader-and-public-example.md`에서 확인했다.
- 폰트 비교 자료는 screenshots에 보존된 첫 화면만으로는 본문 변화를 보여주기 어려워 기존 docs/process의 원본 자료를 함께 사용했다.
- `process-assets.json`은 8개 이미지의 원본 경로·영상 경로·SHA-256을 기록한다. 이미지를 새로 생성하거나 원본 내용을 바꾸지 않았다.
- 세계 여행 사진의 작가 이름을 화면에 표기했다. 원본·이용 조건은 `public/travel-photos/CREDITS.md`에 있다. 글꼴 라이선스는 `video/public/fonts/LICENSE.txt`에 있다.
- 계정 보호 결과는 기존 공개 문서에 기록된 실제 시험의 요약이다. 이 영상 제작 중 계정 시험을 다시 하지 않았으며, 한 Chrome 프로필의 두 탭과 별도 물리 기기 검증을 구분했다. 개인 계정 화면·식별자·개인 여행은 사용하지 않았다.

## 음성과 재현

Edge TTS의 `ko-KR-SunHiNeural` 음성을 사용했다. 공개 소개 대본만 전송했으며 유료 생성 API는 사용하지 않았다. 배경음악은 넣지 않았다. `build-process-audio.py`는 edge-tts가 설치된 Python에서 실행하며, 기존 원본 MP3와 대본이 같으면 재사용한다. 생성 속도 +8%, 합성 시 atempo 1.14, 구간 사이 0.4초를 적용했다.

저장된 음성을 사용한 재렌더에는 음성 생성이나 네트워크 요청이 필요 없다.

```powershell
npm run video:typecheck
node video/validate-process.mjs
npx remotion studio video/process-narrated.tsx --public-dir=video/public
npx remotion render video/process-narrated.tsx TravelProcessNarrated video/out/제출본/travel-process-narrated.mp4 --public-dir=video/public --concurrency=2 --browser-executable="C:\Program Files\Google\Chrome\Application\chrome.exe" --codec=h264 --crf=18 --disallow-parallel-encoding
```

원본 음성 MP3와 합성 WAV는 `public/process/audio/`, 캡처 복사본은 `public/process/`에 있다. 기존 `root.tsx`·과정 영상 초안·55초 트레일러와 원본 캡처는 보존한다. 최종 MP4는 제출본 폴더에서 Git에 포함한다. 노션 업로드는 별도 작업이다.

## 검수 범위

대표 프레임으로 전후 비교, 요청 문구, 변경 이유, 자막과 출처 배치를 확인했다. 표지를 설명하는 동안 표지가 보이도록 글꼴 장면의 이동 타이밍을 조정했다. 자동 검사는 원본 복사 일치·인용문 존재·대본/타임라인 일치·길이·구간 충돌을 확인한다.

이 환경은 직접 청취를 지원하지 않으므로 발음·억양의 자연스러움은 청취 검수하지 못했다. 음성 검수는 트랙·구간·파형·음량·클리핑 및 장면 배치의 기술적 검사 범위다.

### 최종 MP4 검사 — 2026-11-29

- Remotion 렌더 종료 코드 0. FFprobe: H.264, 1920×1080, 30fps, 5,154프레임, 영상 171.800초. AAC 48kHz 스테레오, 컨테이너 171.819초(오디오 패킷 단위 차이). 파일 크기 19,578,222바이트.
- FFmpeg 전체 영상 디코딩·재인코딩과 오디오 추출 검사 통과.
- 최종 MP4에서 추출한 모노 24kHz 음성: peak -6.03 dBFS, RMS -20.83 dBFS, 클리핑 0샘플. 22개 구간 모두 신호 확인.
- 이미지 원본 8쌍 해시, 실제 요청 인용 4개, 대본·타임라인 22개 구간 대조 통과. `video:typecheck`, `video:process:check`, 기존 `video:check-evidence`, `git diff --check` 통과.
- 도입, 색상, 글꼴, 세계 여행 첫 화면, 모바일 읽기, 검증 범위, 마무리의 대표 프레임 확인. 검수용 PNG·추출 음성·SRT는 `out/검수/`에 보관.
- 기존 트레일러·과정 영상 초안과 원본 캡처 보존. 강제 푸시·커밋 합치기·새 커밋·푸시·외부 업로드는 실행하지 않았다.


## 제출 정리

사용자 요청에 따라 최종 영상 코드·소재와 MP4 두 편을 Git 추적 대상에 포함했다. 위 검수 기록의 미커밋·미푸시 표기는 제작 직후의 상태이며, 이후 제출 정리 커밋으로 보존한다. 노션·패들릿 업로드는 별도다.
