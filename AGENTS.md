# AGENTS.md — saegim(새김)

Claude Code, Codex 등 모든 에이전트가 공통으로 따르는 규칙입니다. 이 파일은 짧게 유지하고, 자세한 내용은 `docs/`를 읽습니다.

## 프로젝트 한 줄
개발자가 하루 끝에 적은 학습 메모를 개념 항목으로 정리하고, 내 말로 답하게 하는 질문·근거 링크·주간 재질문으로 "AI 없이도 설명할 수 있는 지식"을 쌓게 하는 회고·recap 앱. 5주 개인 사이드 프로젝트(12/8에 1주 연장, 기능별 데모 3회, 최종 데모 2026-12-30), 1차 사용자는 본인 + 스터디원 2명.

## 먼저 읽을 문서
1. `docs/00-overview.md` — 문제·페르소나·MVP 기능·비목표·일정
2. `docs/adr/0001-stack.md`, `docs/adr/0002-backend-runtime.md` — 확정된 기술 스택, 버전과 이유
3. `docs/README.md` — 문서 인덱스와 **설계 체크리스트(아직 비어 있는 부분)**

문서와 코드가 충돌하면 임의로 고치지 말고 나에게 알려 주세요.

## 확정된 스택 (바꾸려면 ADR을 새로 작성)
- Backend: Java 21(LTS), Spring Boot 4.1.x, Spring AI 2.0.x (확정, 12/2). 빌드 도구는 Gradle(Groovy DSL, 확정 12/2). 버전과 최소 패치 기준은 `docs/adr/0002-backend-runtime.md`(확정, 12/2)를 따른다. JDK는 CVE-2026-114938 수정 빌드 이상만 쓴다
- Frontend: React + TypeScript, Vite SPA, 모바일 반응형. SEO·SSR 불필요
- DB: PostgreSQL, 데이터 접근은 JPA(확정, 12/2), 마이그레이션은 Flyway(확정, 12/1)
- 배포: EC2 한 대 + Docker Compose(nginx, app, db). nginx가 TLS 종료, 정적 파일 서빙, `/api/*`를 `http://app:8080`으로 프록시 (같은 출처 → CORS 불필요)
- CI: GitHub Actions. 테스트: 단위·통합, DB는 Testcontainers(제안)
- LLM: 제공사·모델은 3주차 평가 실행(12/15) 후 확정. Spring AI 구조화 출력 + 스키마 검증, 최상위는 배열이 아니라 래퍼 객체 (Spring AI 도입 확정, 12/2. Spring AI의 자동 재시도는 끄고 재시도는 사용자가 직접 한다. 호출 1번 = 로그 1행 = 시도 1회, 12/3 `docs/design/llm-concept-extraction.md` E3-1)

## 지켜야 할 제약
- 인증은 세션 쿠키(`HttpOnly`, `Secure`, `SameSite=Lax`). 로그인은 카카오 OAuth2, 세션은 Spring Session JDBC, 신규 가입은 초대 코드(확정 12/3, 세부는 `docs/design/auth.md`). 프론트는 API를 `/api` 상대 경로로만 호출한다.
- app(8080), db(5432)는 호스트에 `ports`로 열지 않는다. nginx만 80/443.
- 비밀값(API 키, DB 비밀번호)은 환경변수/`.env`로만 주입하고 커밋하지 않는다. `.env.example`만 커밋한다.
- LLM 출력은 반드시 스키마 검증을 거친다. LLM 답변은 단독 근거로 인정하지 않되(출처 유형 라벨 규칙), 저장을 막지 않고 경고만 한다.
- LLM 호출은 호출 로그(모델, 지연, 실패, 토큰, 비용 추정)를 남기고, 사용자별 일일 호출 상한과 월 비용 상한(제안: $10 하드)을 적용한다.
- 로그는 요청 ID 기반 JSON 구조화 로그. 메모 본문 같은 개인 학습 기록은 로그에 남기지 않는다.
- 취약점 대응 운영: Docker 이미지를 주기적으로 재빌드해 패치된 JDK를 반영하고, GitHub Dependabot으로 의존성·이미지 취약점 알림을 받는다. 주기와 처리 기준은 첫 배포 전 `docs/design/security-privacy.md`에서 정한다(미정).

## 이번에 하지 않는 것 (범위 밖)
재질문 푸시 알림(재질문은 매주 토요일 recap 화면에서 진행), 커뮤니티·시장 트렌드, GitHub 자동 수집, 음성 입력, 네이티브 앱, 출처 신뢰도 자동 판정, 쿠버네티스, S3+CloudFront, WebSocket. 새 아이디어는 구현하지 말고 `docs/00-overview.md`의 "MVP 이후 후보"에만 기록한다.

## 작업 방식
- **설계는 공동 작성한다.** 에이전트가 주제 하나씩 초안을 제안하고(근거·대안·미확인 사항 표시), 내가 읽고 수정하거나 질문하며, 확정은 내가 한다.
- 설계 대화는 한 번에 한 주제, 한 메시지에 결정 1~2개만 다룬다. 연관된 질문은 주제로 묶어 순서를 정한다.
- 설계와 구현을 같은 브랜치에서 섞지 않는다. 한 브랜치에는 한 도구(Claude Code 또는 Codex)만 쓴다.
- 구현 전에 변경 계획을 짧게 보여 주고, 큰 변경은 승인 후 진행한다.
- 핵심 도메인 로직(재질문 대상 선정·답변 비교, 출처 라벨 규칙, LLM 응답 파싱·검증)은 테스트를 함께 작성한다. LLM 호출은 테스트에서 목킹한다.
- 완료 보고에는 실행한 명령과 테스트 결과를 포함한다. 실행하지 않은 것은 실행했다고 쓰지 않는다.
- 추측한 사실(버전, API 이름, 가격)은 확인 전까지 "미확인"으로 표시한다.
- 브랜치·머지·커밋은 `docs/adr/0004-git-workflow.md`를 따른다. GitHub Flow: `main`에서 `<접두어>/<설명>` 브랜치(`design`, `feat`, `fix`, `refactor`, `test`, `chore`)를 따고, `main`에 직접 커밋하지 않으며 PR로만 머지한다.
- 머지는 squash이고 PR 제목·설명이 그대로 `main`의 커밋 메시지가 된다. PR 제목은 Conventional Commits(`type(scope): 한국어 요약`, type은 영문)로 쓰고, 설명은 `.github/pull_request_template.md`를 채운 뒤 안내 주석을 지운다.
- 머지는 사람이 한다. 에이전트는 PR 생성, CI 실패 수정, 리뷰 반영까지만 하고 머지하지 않는다(`main`은 PR 필수 보호 규칙이 걸려 있다).

## 저장소 구조 (제안)
```
saegim/
├─ AGENTS.md  CLAUDE.md  README.md
├─ docs/            # 개요, ADR, 설계 문서, 연구 노트
├─ backend/         # Spring Boot
├─ frontend/        # React + TS (Vite)
└─ deploy/          # docker-compose.yml, nginx conf, .env.example
```
구조는 제안이다. 다른 구조가 낫다면 이유와 함께 제안하되 임의로 바꾸지 않는다.

## 명령어
전제: JDK 21(Temurin 21.0.13.1 이상 권장, ADR 0002), Node.js 20.19+ 또는 22.12+(CI는 24), Docker(테스트·로컬 DB).

```bash
# 로컬 DB (PostgreSQL만, 127.0.0.1:5432)
cp deploy/.env.example deploy/.env          # 처음 한 번, 비밀번호 수정
docker compose -f deploy/docker-compose.dev.yml --env-file deploy/.env up -d
docker compose -f deploy/docker-compose.dev.yml --env-file deploy/.env down   # 중지(-v를 붙이면 데이터 삭제)

# backend (backend/에서)
./gradlew test       # 단위·통합 테스트. Testcontainers가 Docker로 PostgreSQL을 띄운다
./gradlew bootRun    # 8080. DB_URL·DB_USERNAME·DB_PASSWORD 환경변수(기본값은 application.yml)
./gradlew build      # 테스트 포함 빌드

# frontend (frontend/에서)
npm ci               # 의존성 설치(lockfile 기준)
npm run dev          # 5173. /api/* 요청은 localhost:8080으로 프록시
npm run lint         # oxlint
npm run build        # tsc -b && vite build → dist/
```
- API 경로는 `/api/v1/...`로 시작한다(`design/api-feature1.md` F0). 프록시는 경로를 바꾸지 않는다.
- API 공통 규약(오류는 RFC 9457 + `code`, 2xx/4xx/5xx 기준, 시각·날짜 형식, 쓰기 응답은 리소스 전체, 커서 목록)은 `docs/adr/0005-api-conventions.md`를 따른다.
- CI: `.github/workflows/backend.yml`(체크 이름 `backend-test`, `./gradlew test`), `frontend.yml`(`frontend-build`, `npm ci`·lint·build). 모든 PR과 `main` push에서 돈다(paths 필터 없음: 필터로 건너뛴 필수 체크는 Pending으로 남아 머지를 막는다).
