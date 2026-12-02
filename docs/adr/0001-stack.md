# ADR 0001: 기술 스택

- 상태: 확정
- 날짜: 2026-11-26

## 결정
Spring Boot(백엔드), React + TypeScript(Vite SPA, 프론트), PostgreSQL(DB), EC2 한 대에서 Docker Compose(nginx, app, db)로 배포한다.

## 이유
- Spring Boot와 React 경험이 있어 학습 비용이 없다.
- 스케줄러(`@Scheduled`)와 선언적 트랜잭션(`@Transactional`)이 Spring에 내장돼 있어 재질문 스케줄러를 바로 구현할 수 있다.
- 로그인 후 쓰는 비공개 앱이라 SEO·SSR이 필요 없고, 화면이 5개 이하라 SPA로 충분하다.
- TypeScript로 API 응답 타입을 고정한다.
- nginx가 정적 파일과 `/api/*` 프록시를 맡아 화면과 API가 같은 출처가 되므로 CORS 설정이 필요 없고 쿠키 인증이 단순해진다.

## 고려한 대안
- FastAPI, Node.js: I/O 대기에 강하고 가볍지만 스케줄러 같은 도구를 추가해야 하고 숙련도 이점이 없다.
- Thymeleaf + htmx, Next.js: 프론트 역량 어필이 약하거나 SSR이 필요 없다.
- S3 + CloudFront: 구성 요소가 늘어 이번 범위 밖이다.

## 트레이드오프
- JVM 메모리와 기동 시간(힙 제한 필요)
- LLM 신기능 반영이 Python SDK보다 늦을 수 있음
- 프론트·백엔드 빌드와 배포 단위가 늘어남

## 재검토 조건
공개 소개 페이지가 필요할 때, 실시간 기능이 커질 때, 서버를 여러 대로 늘릴 때.

## 함께 확정된 운영 규칙
- nginx: TLS 종료, `dist` 정적 서빙, `/api/*` → `http://app:8080`. 내부 구간은 http.
- 호스트에 여는 포트는 nginx의 80/443뿐. app(8080), db(5432)는 `ports`로 열지 않는다.
- 보안 그룹: 80/443 공개, SSH는 내 IP로 제한(가능하면 Session Manager), Elastic IP 연결.
- Compose: 서비스 이름으로 통신(`db:5432`), `db`에 healthcheck와 `condition: service_healthy`, 비밀값은 `.env`/환경변수.
- 세션 쿠키(`HttpOnly`, `Secure`, `SameSite=Lax`), `server.forward-headers-strategy=framework`.
- 실시간: MVP는 일반 HTTP. SSE는 LLM 진행상황 표시가 필요해질 때(nginx `proxy_buffering off`). WebSocket은 쓰지 않는다.

## 아직 결정하지 않은 것
- Spring Boot·Java 버전 → ADR 0002 (언어는 Java로 확정, 2026-12-01)
- LLM 제공사·모델 → 1주차 평가 후 ADR
- 도메인, HTTPS 인증서 방식, AWS 예산 알림 → ADR 0003
