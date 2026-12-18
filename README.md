# Family Talk — 나트랑 가족여행 실시간 통역 PWA

iPhone 17 Pro · iPhone Duo(폴더블)에서 부모님이 바로 사용할 수 있는 한·베·영 실시간 음성 통역 웹앱입니다.

## 주요 기능
- **단일 키 BYOK (Bring Your Own Key):** Gemini 또는 OpenAI 중 **원하는 API 키 1개만** 웹사이트에서 입력하면 즉시 모든 기능(실시간·버튼·약전파 폴백)이 동작합니다. 발급 사이트 바로가기 + 원탭 붙여넣기 + 연결 테스트 + 브라우저 자동 저장 지원.
- **실시간 음성 통역 (Primary):** 한↔베·영 자동 감지 양방향 스트리밍 + 상태 반응형 Voice Orb.
- **눌러서 통역 (PTT + 약전파 HTTP 폴백):** 시끄러운 야시장·식당용 Tap-to-Talk 2버튼.
- **오프라인 3층 생존 스위트:** 네트워크 자동 감지, 나트랑 필수 회화 40+(한글 발음), 조합형 주문 빌더, VND↔KRW 환산·흥정 카드, 즐겨찾기(★)·과거 번역 통합 검색.
- **iPhone Duo 특화 대면 분할 (`🔄 마주보기`):** 180° 마주보기 ↔ 0° 나란히 전환 + 현지어 상태 안내.
- **Papago·Apple Translate UX:** `[🔊 다시 듣기]` 2단계 속도(1회 보통 → 2회 🐢 느리게), `44~56px` 크게 보기 모달, 어르신 큰 글씨 모드.

## 초간단 배포 (Vercel — 환경변수 없이 0-Config 배포 가능!)
1. 이 폴더를 GitHub 저장소에 push
2. [Vercel](https://vercel.com)에서 저장소 import → **환경변수 없이 바로 Deploy** 가능!
   - *(가족 전용 PIN 잠금을 원할 때만 `FAMILY_PIN`, `AUTH_SECRET`을 Vercel Environment Variables에 추가)*
3. 배포된 HTTPS URL을 iPhone 17 Pro / iPhone Duo의 Safari로 접속
4. 첫 화면의 **AI API 키 설정**에서 Google AI Studio 또는 OpenAI 링크를 눌러 키 복사 → 붙여넣기 → 저장
5. Safari 하단 **공유 → 홈 화면에 추가**로 앱처럼 설치

## 로컬 개발 실행
```powershell
npm run dev
```
`http://localhost:3000` 접속 후 웹사이트에서 바로 API 키를 입력해 테스트할 수 있습니다.
