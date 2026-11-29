# 여행의 결 영상 — 최종 제출 파일 안내

**최종 제출 영상 두 편은 아래 MP4입니다.**

- [트레일러 — 55초](out/제출본/travel-trailer-narrated-55s.mp4)
- [만든 과정 소개 — 2분 52초](out/제출본/travel-process-narrated.mp4)

한국어 내레이션과 자막이 포함되어 있습니다. 별도 음성·자막·소스 파일을 함께 올릴 필요는 없습니다. 이 안내는 로컬 파일 위치를 뜻하며 노션 업로드 완료를 뜻하지 않습니다.

## 현재 상태

- 트레일러: 55초, 1920×1080, 30fps, H.264 영상 + AAC 한국어 음성. 배경음악 없음. 제작·렌더 완료.
- 검수: 전체 영상 디코딩, 음성 트랙·구간·클리핑 검사 및 대표 프레임 확인 완료. 이 환경에서는 직접 청취하지 못하여 발음·억양의 자연스러움은 청취 검수 범위에 포함되지 않습니다.
- 과정 영상: 171.8초, 1920×1080, 30fps, H.264 + AAC 한국어 내레이션. 실제 요청·이유와 네 가지 전후 비교를 포함한 최종 MP4 제작·검증 완료. 자세한 근거는 [제작 기록](PROCESS-NARRATED.md)에 있습니다. 기존 150초 무음 검토본은 별도 보존했습니다.
- 이전 45초 초안과 과정 영상 검토본은 이전버전 폴더에 있습니다. 60초 무음 트레일러 전용 파일은 사용자 요청으로 삭제했습니다. 45초 초안은 과거 렌더 중단 이력이 있으므로 최종본으로 사용하지 마세요.

## 폴더 안내

```text
video/
├─ out/
│  ├─ 제출본/
│  │  ├─ travel-trailer-narrated-55s.mp4  ← 트레일러
│  │  └─ travel-process-narrated.mp4      ← 만든 과정 소개
│  ├─ 이전버전/                         ← 이전 MP4 2개
│  └─ 검수/                             ← 대표 프레임, 추출 음성, 별도 SRT
├─ process-narrated.tsx                 ← 최종 과정 영상 Remotion 코드
├─ process-script.json, process-timeline.json ← 과정 영상 대본·타이밍
├─ process-assets.json, validate-process.mjs  ← 원본 경로·해시·검사
├─ build-process-audio.py               ← 과정 영상 음성 생성·합성
├─ trailer-narrated.tsx                  ← 최종 트레일러 Remotion 코드
├─ narration-script.json                ← 한국어 내레이션 대본
├─ narration-timeline.json              ← 장면·음성·자막 타이밍
├─ generate-narration.py                 ← 음성 생성 스크립트
├─ assemble-narration.py                 ← 구간 음성 합성 스크립트
├─ photo-assets.json                    ← 사진 경로·저작권 정보
├─ public/                              ← 재편집·렌더에 필요한 소재
│  ├─ process/                          ← 과정 영상 캡처·audio/ 음성
│  ├─ narration/                        ← 원본 MP3, 구간 WAV, 최종 full-55s.wav
│  ├─ narrated/                         ← 여행책 사진
│  ├─ trailer/                          ← 기능 소개 캡처
│  ├─ before/, after/                   ← 과정 영상 전후 증거
│  └─ fonts/                            ← 글꼴과 라이선스
├─ root.tsx, index.tsx                   ← 기존 초안·과정 영상 코드
└─ evidence.json, validate-evidence.mjs  ← 과정 영상 증거와 검사
```

`out/제출본/`의 최종 MP4 두 편은 Git에 포함합니다. 이전 버전과 검수 출력은 계속 제외합니다. 저장소 푸시는 노션·패들릿 제출과 별개입니다. 별도 SRT는 `out/검수/travel-trailer-narrated-55s.srt`에 있으며 편집용 선택 자료입니다. 영상 자체에 자막이 들어 있습니다.

폴더 정리 때 기존 출력 30개를 이동하고 이동 전후 SHA-256 해시 일치를 확인했습니다. 이후 사용자 요청으로 60초 버전 전용 코드·제작 문서·MP4·검수 이미지 6개·모바일 캡처 1개, 총 10개 파일을 삭제했습니다. 55초 최종본과 재편집 소스·음성·공용 사진 및 캡처·과정 영상 자료는 보존했습니다. 삭제 직후 나머지 파일의 해시 일치를 확인했으며, 안내 문서만 현재 상태에 맞춰 갱신했습니다. 기존 커밋 기록은 변경하지 않았습니다.

## 최종 트레일러 재편집·렌더

프로젝트 루트에서 실행합니다. 설치된 의존성이 없다면 먼저 `npm ci`를 실행하세요. 저장된 음성이 있으므로 다시 렌더할 때 음성을 재생성할 필요는 없습니다.

```powershell
npm run video:typecheck
npx remotion studio video/trailer-narrated.tsx --public-dir=video/public
npx remotion render video/trailer-narrated.tsx TravelTrailerNarrated55 video/out/제출본/travel-trailer-narrated-55s.mp4 --public-dir=video/public --concurrency=2 --browser-executable="C:\Program Files\Google\Chrome\Application\chrome.exe" --codec=h264 --crf=18 --disallow-parallel-encoding
```

렌더 명령은 같은 경로의 제출 파일을 갱신합니다. 승인된 버전을 보존하려면 렌더 전에 별도로 복사하세요. 구체적인 대본·소재·검수 기록은 [55초 트레일러 제작 기록](TRAILER-NARRATED.md)에 있습니다.

## 최종 과정 영상 재편집·렌더

```powershell
npm run video:process:check
npx remotion studio video/process-narrated.tsx --public-dir=video/public
npm run video:process:final -- --browser-executable="C:\Program Files\Google\Chrome\Application\chrome.exe"
```

한국어 음성과 자막은 저장된 자료를 사용합니다. 별도 자막은 `out/검수/process-narrated.srt`입니다. 원본 캡처의 경로·해시와 실제 요청 인용은 자동 대조 검사에 포함됩니다. 새로 렌더하면 같은 경로의 과정 영상 MP4가 갱신됩니다.

## 기존 초안과 과정 영상

```powershell
npm run video:studio
npm run video:trailer
npm run video:process:preview
npm run video:check-evidence
```

위 Studio는 기존 `TrailerDraft`와 `ProcessDraft`를 엽니다. `video:trailer`는 최종 55초 영상이 아니라 45초 초안을 렌더합니다. 두 렌더 스크립트의 출력 위치는 `out/이전버전/`입니다. 필요하면 렌더 명령 뒤에 `-- --browser-executable="C:\Program Files\Google\Chrome\Application\chrome.exe"`를 추가합니다.

과정 영상에는 실제 색상·글꼴·유리 질감 요청, 수정 전후 화면, 이유와 커밋 `879e294`를 연결한 기존 사례가 있습니다. 이 설명은 기존 무음 초안의 내용입니다. 최신 최종본은 별도 `process-narrated.tsx`에서 네 가지 사례와 검증 범위를 설명합니다. 사용자 지시 원문은 `docs/process/prompts.md`, 비교 원본은 `docs/process/before/`와 `after/`에 있습니다.

`evidence.json`의 각 사례는 전후 이미지 경로, 사용자 지시 원문, 변경 이유, 관련 커밋을 보관합니다. `video:check-evidence`는 필드와 파일 누락을 검사하며 내용의 진실성을 자동으로 입증하지는 않습니다. 유리 질감 비교는 정지 화면이며 호버 동작 녹화가 아닙니다.

## 화면·사진 소재

`npm run build`와 `npm run start`로 로컬 앱을 실행한 뒤 `node video/capture.mjs`로 예시 입력·편집 화면을 캡처할 수 있습니다. 재캡처는 기존 입력 이미지를 갱신할 수 있으므로 필요한 경우에만 실행하세요. 시연용 입력은 실제 사용자 수정 지시의 증거로 집계하지 않습니다.

최종 트레일러는 실제 앱 캡처와 공개 도쿄 예시를 실제 Guidebook 컴포넌트로 렌더한 화면을 사용합니다. 여러 시연 여행의 기능 소개이며 하나의 여행 생성 과정을 녹화한 영상이 아닙니다. 사진 출처는 `photo-assets.json`과 `public/travel-photo-credits.md`, Pretendard 라이선스는 `public/fonts/LICENSE.txt`에 보관합니다. 유료 생성 API는 사용하지 않았습니다.

[Remotion 공식 렌더 문서](https://www.remotion.dev/docs/cli/render)
