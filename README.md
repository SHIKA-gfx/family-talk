# Family Talk — 나트랑 가족여행 실시간 통역 PWA

iPhone 17 Pro · iPhone Duo(폴더블)에서 부모님이 바로 사용할 수 있는 한·베·영 실시간 음성 통역 웹앱입니다.

## 엔진 구성
- **Google Gemini (기본 상시 엔진):** Vercel 환경변수(`GEMINI_API_KEY`)에 한 번만 등록해 두면 가족 모두 별도 키 입력 없이 즉시 실시간·버튼 통역 및 다시 듣기 TTS를 사용할 수 있습니다.
- **OpenAI / ChatGPT (선택 BYOK 엔진):** ChatGPT 엔진을 원할 때만 앱 상단 `OpenAI` 또는 `🔑` 버튼에서 OpenAI API 키를 입력해 사용합니다. (OpenAI 발급 사이트 바로가기 · 붙여넣기 · 연결 테스트 · 브라우저 자동 저장 지원)

## Vercel 배포 및 iPhone 17 Pro 테스트 방법
1. 이 폴더를 GitHub 비공개 저장소에 push
2. [Vercel](https://vercel.com)에서 저장소 import → **Environment Variables**에 아래 입력 후 Deploy:
   - `GEMINI_API_KEY`: 본인 Google AI Studio API 키 *(필수 — 기본 상시 엔진)*
   - `FAMILY_PIN`, `AUTH_SECRET`: 가족 4자리 비밀번호 *(권장 — 외부인 사용 방지; 단독 테스트 시 비워도 동작)*
3. 배포된 HTTPS URL을 iPhone 17 Pro Safari로 접속 → 별도 키 입력 없이 바로 Gemini 실시간 통역 테스트
4. ChatGPT로도 비교해 보고 싶다면 상단 **`OpenAI`** 버튼 탭 → OpenAI 키 붙여넣기 → 즉시 전환
5. Safari 하단 **공유 → 홈 화면에 추가**로 앱처럼 설치

## 로컬 개발 실행
```powershell
Copy-Item .env.example .env.local
# .env.local에 GEMINI_API_KEY 입력
npm run dev
```
