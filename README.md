# Family Talk — 나트랑 가족여행 실시간 통역 PWA

iPhone 17 Pro · iPhone Duo(폴더블)에서 부모님이 바로 사용할 수 있는 한·베·영 실시간 음성 통역 웹앱입니다.

## 주요 기능 (MVP)
- **실시간 음성 통역 (Primary):** 한↔베·영 자동 감지 양방향 스트리밍
- **듀얼 엔진 전환:** Gemini (`gemini-4-live`) ↔ OpenAI (`gpt-realtime-2.1-mini` / `2.1`) 상단 원탭 전환 + 장애 시 원탭 Failover
- **눌러서 통역 (PTT + 약전파 HTTP 안전 모드):** 시끄러운 야시장·식당용 Tap-to-Talk 2버튼 (`🇰🇷 한국어 말하기` / `🇻🇳·🇺🇸 상대방 듣기`) 및 약전파 HTTP 폴백(`gemini-3.8-flash` + `gemini-3.8-flash-lite-tts`)
- **iPhone Duo 특화 대면 분할 모드 (`🔄 마주보기`):** 180° 회전 분할 화면 + 현지어 상태 안내
- **크게 보기 모달 (`⛶ 크게보기`) & 다시 듣기 (`🔊`):** 야시장·택시용 `44~56px` 플래시카드
- **보안·비용 안전장치:** 가족 4자리 PIN 쿠키 인증(30일), Ephemeral Token 클라이언트 직결, 5분 자동 종료, 백그라운드 자동 정지, 일일 세션 상한

## 빠른 시작 (로컬 실행)

1. 환경변수 파일 생성:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. `.env.local`에 `FAMILY_PIN`, `AUTH_SECRET`, 그리고 `GEMINI_API_KEY` / `OPENAI_API_KEY` 중 하나 이상을 입력합니다. (둘 다 넣으면 앱에서 실시간 스위칭 가능)
3. 개발 서버 실행:
   ```powershell
   npm run dev
   ```
4. 브라우저에서 `http://localhost:3000` 접속.

## iPhone 실기기 테스트 & 배포 (필수: HTTPS)
iOS Safari는 `https://` 환경에서만 마이크(`getUserMedia`)를 허용합니다.

1. GitHub 비공개 저장소에 이 폴더를 push
2. [Vercel](https://vercel.com)에서 저장소 import → Environment Variables에 `.env.local` 값 입력 → Deploy
3. 부모님 iPhone 17 Pro / iPhone Duo의 Safari에서 배포 URL 접속 → 가족 PIN 입력
4. Safari 하단 **공유 버튼 → 홈 화면에 추가**로 앱 설치
