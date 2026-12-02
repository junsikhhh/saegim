# docs 인덱스

| 파일 | 내용 | 상태 |
|---|---|---|
| `00-overview.md` | 프로젝트 개요 (문제·페르소나·MVP·비목표·일정). Notion 개요 v1.1을 옮김 | 확정 v1.1 + 12/1 일정 조정 (열린 질문 3개 남음) |
| `adr/0001-stack.md` | 스택 결정 기록 | 확정 |
| `research/ai-era-competency.md` | AI 시대 인재 역량 논지 원문(`개요.md`) | 참고용 |
| `adr/0004-git-workflow.md` | 브랜치 전략(GitHub Flow)·squash merge·커밋 컨벤션(Conventional Commits) | 확정 (12/3) |
| `kickoff-prompt.md` | Claude Code 첫 세션 프롬프트 | 사용 후 삭제해도 됨 |
| `design/` | 아래 체크리스트의 설계 문서가 들어갈 곳 (내가 먼저 초안 작성) | 비어 있음 |

Notion 개요가 원본이 아니라 **이 저장소의 `00-overview.md`가 원본**이다. 이후 변경은 여기서 하고, Notion은 공유용으로만 쓴다.

## 설계 체크리스트 (비어 있는 부분)

우선순위는 "지금 구현을 막는가" 기준이다. 각 항목은 `docs/design/<파일>`에 내가 먼저 초안을 쓰고 에이전트가 검토한다.

### P0 — 기능 1(메모 → 개념 후보 → 저장) 구현 전에 필요
| 항목 | 파일 | 담을 내용 |
|---|---|---|
| 열린 결정 | `adr/0002-…` | Spring Boot 언어(Java/Kotlin)와 버전 (Java 21+면 가상 스레드 가능) |
| 도메인 모델·ERD | `design/domain-model.md` | users, memos, concepts, sources(링크·유형 라벨·확인일), questions, answers(이해/애매/모름), review_schedule, llm_call_log, events. 관계·제약·인덱스, 삭제 정책 |
| 인증·가입 방식 | `design/auth.md` | 3명 규모: 초대 코드/관리자 생성 계정/이메일 가입 중 택일, 비밀번호 해시, 세션 만료, 로그아웃 |
| 기능 1 API | `design/api-feature1.md` | 엔드포인트, 요청·응답 타입, 오류 형식, 멱등성(중복 저장), 페이지네이션 |
| 개념 추출 LLM 계약 | `design/llm-concept-extraction.md` | 프롬프트 v0, 출력 JSON 스키마(래퍼 객체), 검증·재시도 규칙, 실패 시 사용자 화면 |
| LLM 평가 세트·기준 | `design/llm-eval.md` | 실제 메모 10개, 채점 기준(개념 후보 품질·스키마 위반·지연·비용), 후보 모델 4개, 통과 기준 |

### P1 — 기능 2(이해 질문) 구현 전
| 항목 | 파일 | 담을 내용 |
|---|---|---|
| 질문·피드백 LLM 계약 | `design/llm-questions.md` | 질문 생성·피드백 프롬프트와 스키마, "내 메모 근거 vs LLM 일반 지식" 구분 표시 규칙, 건너뛰기 |
| 이해도·오류 신고 규칙 | `design/understanding.md` | 이해/애매/모름 판정 주체(자가 평가 vs LLM), 오류 신고 흐름과 저장 |
| 화면 흐름 | `design/ux-flow.md` | 5개 이하 화면, 입력 → 후보 확인 → 질문 → 저장 흐름, 모바일 기준 와이어 |
| 비용 통제 구현 | `design/cost-control.md` | 사용자별 일일 호출 상한, 월 누적 토큰 카운터, $5 알림·$10 차단 동작 |

### P2 — 기능 3(recap·재질문) 구현 전
| 항목 | 파일 | 담을 내용 |
|---|---|---|
| 재질문 로직 | `design/review-scheduling.md` | 1·3·7일 간격 상태 전이, 답변 결과에 따른 다음 간격, "오늘 복습할 항목" 조회 기준 |
| 시간 기준 | (위 문서에 포함) | 시간대(KST), "하루"의 경계, 서버 시각 vs 사용자 시각 |
| 주간 recap 내용 | `design/weekly-recap.md` | 한 주 요약 항목, 이해도 분포, LLM 사용 여부 |

### P3 — 배포·운영 (2주차 AWS 첫 배포 전)
| 항목 | 파일 | 담을 내용 |
|---|---|---|
| 이벤트·로그 스키마 | `design/observability.md` | 성공 지표 5개를 계산할 이벤트 목록과 필드, JSON 로그 필드(요청 ID 등) |
| 테스트 계획 | `design/test-plan.md` | 핵심 도메인 테스트 목록, LLM 목킹 방식, Testcontainers 범위, CI 단계 |
| 운영 파일 | `deploy/` | Dockerfile(백/프론트), docker-compose.yml(healthcheck 포함), nginx.conf, `.env.example` |
| 보안·개인정보 | `design/security-privacy.md` | 메모 전송 고지 문구, 키 관리, 입력 검증, 프롬프트 인젝션 대응, 데이터 삭제·보존 |
| 도메인·HTTPS·예산 | `adr/0003-…` | 도메인, 인증서 방식(Let's Encrypt 제안), AWS 예산 알림 |

## 일정 조정 기록 (2026-12-01)
- 3주차 "알림" 제거: 재질문은 푸시 없이 접속 시 "오늘 복습할 항목"으로 보여 준다(확정).
- 1주차 완료 기준을 "문서 정리, ERD 초안, LLM 평가 세트 준비"로 낮추고, 저장소·Compose·CI 뼈대, ERD 확정, 기능 1 로컬 동작, 첫 단위 테스트는 2주차로 이월했다.
- 2주차가 과밀하다. 12/9 공유 때 기능 1이 로컬에서 동작하지 않으면 AWS 첫 배포를 3주차로 미룬다.

## 설계 문서 작성 규칙
- 한 문서는 한 가지 결정 범위만 다룬다. 결정이 끝나면 ADR 한 건으로 요약한다.
- 모르는 값은 비워 두지 말고 "미정 + 결정 기한"으로 적는다.
- 문서 머리에 상태(초안/검토/확정)와 날짜를 적는다.
