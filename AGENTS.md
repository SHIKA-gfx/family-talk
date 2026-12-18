# AGENTS.md — Family Talk 저장소 공통 규칙
> 볼트 프로젝트 문서: `E:\_01_JAEHYEON_WORKS\_09_AI\10_Projects\web-app\family-talk\`

## 1. 프로젝트 개요
- 베트남 나트랑 가족여행용 실시간 음성 통역 PWA (iPhone 17 Pro · iPhone Duo 타깃).
- 지원 언어: 한국어(`ko`) ↔ 베트남어(`vi`) · 영어(`en`).
- 듀얼 엔진: Gemini (`gemini-4-live`, HTTP 폴백 `gemini-3.8-flash` + `gemini-3.8-flash-lite-tts`) + OpenAI (`gpt-realtime-2.1-mini` / `gpt-realtime-2.1`).

## 2. 개발 규칙
- **보안:** API 키와 `FAMILY_PIN`은 절대 클라이언트에 노출하지 않는다. `.env.local` 및 호스팅 환경변수에만 둔다.
- **OpenAI 레거시 TTS 금지:** `/v1/audio/speech` (`tts-1`, `tts-1-hd`, `gpt-4o-mini-tts`)는 2027-01-06 종료 예정이므로 사용하지 않는다.
- **iOS Safari 오디오 제스처 준수:** `getUserMedia()`와 `AudioContext.resume()`은 반드시 버튼 클릭 핸들러의 첫 동기 구간에서 실행한 뒤 네트워크 요청을 보낸다.
- **비용 가드레일 유지:** 실시간 세션 최대 5분 자동 종료, 서버 일일 세션 상한(`DAILY_SESSION_LIMIT`)을 제거하지 않는다.
- **빌드 검증:** 커밋 전 `npm run build` 통과를 확인한다.
