# AGENTS.md — saegim(새김)

Claude Code, Codex 등 모든 에이전트가 공통으로 따르는 규칙입니다. 이 파일은 짧게 유지하고, 자세한 내용은 `docs/`를 읽습니다.

## 프로젝트 한 줄
개발자가 하루 끝에 적은 학습 메모를 개념 항목으로 정리하고, 내 말로 답하게 하는 질문·근거 링크·간격 재질문으로 "AI 없이도 설명할 수 있는 지식"을 쌓게 하는 회고·recap 앱. 4주 개인 사이드 프로젝트(최종 데모 2026-12-23), 1차 사용자는 본인 + 스터디원 2명.

## 먼저 읽을 문서
1. `docs/00-overview.md` — 문제·페르소나·MVP 기능·비목표·일정
2. `docs/adr/0001-stack.md` — 확정된 기술 스택과 이유
3. `docs/README.md` — 문서 인덱스와 **설계 체크리스트(아직 비어 있는 부분)**

문서와 코드가 충돌하면 임의로 고치지 말고 나에게 알려 주세요.

## 확정된 스택 (바꾸려면 ADR을 새로 작성)
- Backend: Spring Boot (언어·버전은 **미정** → 정해지기 전에 빌드 파일을 만들지 않는다)
- Frontend: React + TypeScript, Vite SPA, 모바일 반응형. SEO·SSR 불필요
- DB: PostgreSQL, 마이그레이션은 Flyway(제안)
- 배포: EC2 한 대 + Docker Compose(nginx, app, db). nginx가 TLS 종료, 정적 파일 서빙, `/api/*`를 `http://app:8080`으로 프록시 (같은 출처 → CORS 불필요)
- CI: GitHub Actions. 테스트: 단위·통합, DB는 Testcontainers(제안)
- LLM: 제공사·모델은 1주차 평가 후 확정. Spring AI 구조화 출력 + 스키마 검증, 최상위는 배열이 아니라 래퍼 객체

## 지켜야 할 제약
- 인증은 세션 쿠키(`HttpOnly`, `Secure`, `SameSite=Lax`). 프론트는 API를 `/api` 상대 경로로만 호출한다.
- app(8080), db(5432)는 호스트에 `ports`로 열지 않는다. nginx만 80/443.
- 비밀값(API 키, DB 비밀번호)은 환경변수/`.env`로만 주입하고 커밋하지 않는다. `.env.example`만 커밋한다.
- LLM 출력은 반드시 스키마 검증을 거친다. LLM 답변은 단독 근거로 인정하지 않는다(출처 유형 라벨 규칙).
- LLM 호출은 호출 로그(모델, 지연, 실패, 토큰, 비용 추정)를 남기고, 사용자별 일일 호출 상한과 월 비용 상한(제안: $10 하드, $5 알림)을 적용한다.
- 로그는 요청 ID 기반 JSON 구조화 로그. 메모 본문 같은 개인 학습 기록은 로그에 남기지 않는다.

## 이번에 하지 않는 것 (범위 밖)
재질문 푸시 알림(재질문은 접속 시 "오늘 복습할 항목"으로 표시), 커뮤니티·시장 트렌드, GitHub 자동 수집, 음성 입력, 네이티브 앱, 출처 신뢰도 자동 판정, 쿠버네티스, S3+CloudFront, WebSocket. 새 아이디어는 구현하지 말고 `docs/00-overview.md`의 "MVP 이후 후보"에만 기록한다.

## 작업 방식
- **설계 초안은 내가 먼저 쓴다.** 에이전트는 초안을 반박·보완·누락 지적하고, 설계를 처음부터 대신 쓰지 않는다. (요청하면 예외)
- 설계와 구현을 같은 브랜치에서 섞지 않는다. 한 브랜치에는 한 도구(Claude Code 또는 Codex)만 쓴다.
- 구현 전에 변경 계획을 짧게 보여 주고, 큰 변경은 승인 후 진행한다.
- 핵심 도메인 로직(재질문 스케줄러, 출처 라벨 규칙, LLM 응답 파싱·검증)은 테스트를 함께 작성한다. LLM 호출은 테스트에서 목킹한다.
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
아직 코드가 없으므로 비워 둔다. 빌드·테스트·실행 명령이 생기면 이 절에 추가한다.
