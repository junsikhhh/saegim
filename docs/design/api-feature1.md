# 기능 1 API (주제 F)

> 상태: **초안 (진행 중)** · 2026-12-08 시작, 12/11 갱신 · 공동 작성(에이전트 제안 → 확정은 본인)
> 순서: F1 엔드포인트·흐름(다시 시도 시 메모 처리 포함) → F2 오류 형식 → F3 멱등성·한도 동시 요청 → F4 타임아웃·길이 값 전달 → F5 목록 페이지네이션.
> E에서 넘겨받은 항목: HTTP 타임아웃 값, 다시 시도 시 메모 수정/새 저장, 길이 값 전달 방식(`llm-concept-extraction.md`), 한도 확인의 동시 요청(`domain-model.md`).

## 확정된 결정
| # | 결정 | 확정일 |
|---|---|---|
| F0 | **API 경로에 버전을 붙인다: `/api/v1/...`.** 호환되지 않는 변경이 생기면 `/api/v2`를 연다. nginx의 `/api/*` 프록시와 프론트의 `/api` 상대 경로 규칙(AGENTS.md)은 그대로 성립한다 | 12/8 |
| F1-1 | **메모 저장과 개념 추출을 분리한다.** ① `POST /api/v1/entries`는 메모만 저장한다(상태 "대기", LLM 호출·시도 차감 없음). ② `POST /api/v1/entries/{id}/extractions`가 LLM을 **동기 호출**해 후보를 돌려준다. "다시 시도"는 같은 항목에 ②를 다시 부르는 것이며, E3-1(호출 1번 = 시도 1회 = `llm_call_log` 1행)과 그대로 맞는다. 진행 표시는 프론트가 요청 동안 스피너·경과 시간·단계 문구로 보여 준다(서버 작업 없음). 이유: 메모 저장과 LLM 실패가 분리돼 트랜잭션 경계가 단순하고, 동기 호출은 지연이 짧으면 가장 작은 구현이다 | 12/8 |
| F1-1a | **비동기 전환 기준: 평가 G에서 측정한 개념 추출 지연의 p95가 10초를 넘으면** ②를 비동기 + 폴링으로 바꾼다(②가 `202`와 작업 상태를 돌려주고, 프론트가 `GET /api/v1/entries/{id}`로 1~2초마다 상태 확인). 메모 저장 API와 상태 모델은 그대로라 전환 비용이 작다. 근거는 아래 "F1-1a 근거" | 12/8 |
| F1-2 | **메모 본문은 추출이 성공하기 전(상태 대기·실패·거절됨·성공(후보 없음))에만 고칠 수 있다.** 추출 성공(후보 1~4개) 뒤에는 잠긴다(성공은 하루 1회라 고쳐도 그날 다시 추출할 수 없고, 고친 본문과 받은 후보가 어긋남). 메서드는 **`PUT /api/v1/entries/{id}` `{ "content": "..." }`**: 지금 클라이언트가 쓸 수 있는 필드가 본문 하나뿐이므로 "쓸 수 있는 필드 전체 교체"로 보고, 상태·생성 시각·후보 같은 서버 관리 필드는 무시한다. 멱등이라 재전송에 안전하다. 수정 시 서버가 길이를 다시 검증하고 상태를 "대기"로 되돌린다. 입력 필드가 늘어 부분 수정이 필요해지면 PATCH로 바꾼다(클라이언트가 같이 배포되는 SPA 하나뿐이라 변경 비용이 작다) | 12/8 |
| F1-3 | **개념 확정은 한 번에 전부 보낸다**: `POST /api/v1/entries/{id}/concepts` `{ "concepts": [ { "name", "memoExcerpt"?, "origin": "LLM" \| "USER" } ] }`. 서버는 한 트랜잭션으로 저장하고 단계를 "개념 확정됨"으로 바꾸며, 이후 본문·개념은 잠긴다(결정 23). 개별 추가·삭제 API는 두지 않는다(부분 저장 상태 방지). 검증: 이름 앞뒤 공백 제거, 빈 이름 거부, **이름 최대 100자(LLM 후보와 같은 값, E3-2. 직접 추가하거나 고친 개념에도 적용, 12/11 추가)**, 요청 안에서 정규화 이름(결정 23 기준) 중복 거부, 1개 이상. 확정 가능 상태는 **성공**과 **성공(후보 없음)**: 후보 없음 항목도 사용자가 직접 추가한 개념으로 확정할 수 있다. **확정 개념 수 상한 = LLM 후보 상한과 같은 값(현재 4, 직접 추가분 포함 합계)**: 설정값 하나(`maxConcepts`)를 프롬프트와 확정 검증이 같이 쓴다. 평가 G에서 후보 상한을 바꾸면 확정 상한도 함께 바뀐다(두 값이 어긋나 LLM 후보를 다 받을 수 없는 상황 방지). 확인 화면에서 LLM 후보는 **빼거나 이름을 고칠 수 있다.** 후보가 이미 4개면 직접 추가하려면 하나를 빼거나, 기존 후보를 원하는 개념으로 고친다(화면에 "최대 4개" 안내, 추가 버튼 비활성화). **저장 구조:** LLM 원본 후보는 개념 행이 아니라 `study_entry`의 `jsonb` 스냅샷으로 저장하고(결정 7·11), 확정한 개념만 개념 테이블의 행이 된다(`study_entry` 1:N 개념, ERD에서 확정) | 12/8 |
| F1-4 | **외부에 노출하는 id = PK = UUID v7.** 순번 id는 추측이 쉬워 소유권 검사 누락이 곧바로 남의 데이터 노출로 이어지고(IDOR), 전체 건수·증가 속도가 드러난다. **id는 앱이 만든다**(Hibernate `@UuidGenerator(style = VERSION_7)`, Hibernate 7.0+ incubating. 뼈대(Spring Boot 4.1.3)의 Hibernate는 7.4.15로 확인, 12/11). **PostgreSQL은 17 유지**: `uuid` 타입은 17에도 있고, DB 함수 `uuidv7()`는 18에서 추가돼 17에는 없다. 그래서 **DB 기본값은 두지 않는다**(`id uuid PRIMARY KEY`, 수동 INSERT·시드 SQL은 id를 직접 적는다). v4가 아닌 v7인 이유: 시간순이라 B-tree 인덱스 끝에 차례로 붙어 무작위 삽입보다 인덱스 부담이 적다(생성 시각이 id에 드러나지만 화면에 어차피 보여 줌). **공통 규칙: 모든 리소스 접근에 소유권 검사 필수, 남의 리소스는 `404`.** 출처: [PG 18 릴리스 노트](https://www.postgresql.org/docs/18/release-18.html), [PG UUID 타입](https://www.postgresql.org/docs/18/datatype-uuid.html), [Hibernate UuidGenerator](https://github.com/hibernate/hibernate-orm/blob/main/hibernate-core/src/main/java/org/hibernate/annotations/UuidGenerator.java) | 12/8 |
| F1-4a | 스키마는 **Flyway SQL로만** 만든다. Hibernate가 스키마를 만들거나 바꾸지 않게 `spring.jpa.hibernate.ddl-auto`를 **`validate`로 명시**한다(시작 시 엔티티↔스키마 일치 검사만 함. PostgreSQL에서 기본값은 `none`, [Spring Boot 문서](https://docs.spring.io/spring-boot/how-to/data-initialization.html)). `jsonb` 등 특수 타입에서 검사가 맞지 않으면 `none`으로 내린다(미확인) | 12/8 |
| F1-5 | **오늘 한도 조회 엔드포인트를 둔다**(예: `GET /api/v1/me/quota` → 남은 성공·시도 횟수, 초기화 시각(KST 자정)). 메모 작성 화면 진입 시 호출해 안내 문구·버튼 비활성화에 쓴다. **오늘 성공 1회를 이미 썼으면 메모 작성 자체를 막는다**(서버도 `POST /api/v1/entries`에서 거부. 성공을 못 쓸 메모가 "대기"로 다음 날까지 남아 '오늘의 내용' 날짜 기준이 흐려지는 것을 막기 위해). 화면 표시는 편의이고 실제 차단은 서버가 매 요청 다시 검사한다(동시 요청은 F3). 응답 필드 이름·경로는 F 마무리 때 확정 | 12/8 |
| F2-1 | **오류 응답 본문은 RFC 9457(Problem Details for HTTP APIs) 형식으로 통일한다.** 표준 필드 `type`·`title`·`status`·`detail`·`instance`에 확장 필드 **`code`(필수)** 를 둔다. 프론트는 `status`나 `detail` 문구가 아니라 **`code`로 분기**한다. 오류마다 필요한 값(예: `attemptsRemaining`)은 확장 필드로 덧붙인다. 구현: Spring `ProblemDetail`을 `@ExceptionHandler`에서 반환하고(`application/problem+json`, `instance`는 요청 경로로 자동), 확장 필드는 `setProperty("code", ...)`로 넣는다(JSON 최상위로 펼쳐짐). **`spring.mvc.problemdetails.enabled=true`** 를 켜 프레임워크 기본 오류(405, 415, 본문 파싱 실패 등)도 같은 형식으로 낸다(기본값 `false`). **Spring Security 필터에서 나는 401·403**은 `@ExceptionHandler`까지 오지 않으므로 `AuthenticationEntryPoint`·`AccessDeniedHandler`에서 같은 형식으로 쓴다(구현 방법은 인증 구현 때 확인, 미확인). 이유: 직접 정한 형식은 결국 비슷한 구조를 새로 만들고 프레임워크 오류 변환도 직접 해야 한다. 표준이라 처음 보는 사람도 구조를 안다. `code` 목록과 HTTP 상태는 F2-2. 출처: [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457), [Spring Framework: Error Responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html), [Spring Boot: Error Handling](https://docs.spring.io/spring-boot/reference/web/servlet.html) | 12/11 |

## F1-1a 근거: 대기 시간 10초
LLM 서비스에 대해 "몇 초까지 참는다"는 단일 기준은 찾지 못했다. 근거들이 모이는 상한이 약 10초다.

| 근거 | 값 | 한계 |
|---|---|---|
| Nielsen 응답 시간 한계 (1993년 이후 유지) | 0.1초 즉시, 1초 사고 흐름 유지, **10초 주의가 흩어지는 한계**. 1초를 넘으면 진행 표시, 길면 완료 예상 시점 제시 권고 | 경험칙이며 상황에 따라 달라진다고 스스로 밝힘 |
| 텍스트 대화 시스템 연구(478명) | **8초를 넘으면** 대기 경험 평가가 나빠짐 | LLM 이전 연구 |
| 모바일 검색(Arapakis 외 2021, 2026 논문 재인용) | 데스크톱보다 관대하나 **7~10초를 넘으면** 급격히 무너짐 | 원문 미확인 |
| CHI'26 연구(240명, LLM 응답 2·9·20초) | 지연보다 **작업 종류**가 행동을 더 좌우. 대기 중 정보 제공이 허용치를 바꿈 | 단일 기준을 내지 않음 |

- 개념 추출은 대화가 아니라 하루 한 번 제출하는 작업이라 채팅보다 관대할 수 있다(추정, 확인 안 함).
- 그래도 비동기로 바꾸는 목적이 "기다리는 동안 다른 일을 할 수 있게 하는 것"이므로, 주의가 흩어지는 시점(10초)을 기준으로 삼는다.
- 처음 제안한 15초는 근거 없는 값이라 폐기했다(12/8).

출처: [NN/g Response Times: The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/), [Impact of Response Latency and Task Type on Human-LLM Interaction (arXiv 2604.06183)](https://arxiv.org/pdf/2604.06183), [Mitigating Response Delays … LLM-powered IVAs (arXiv 2507.22352)](https://arxiv.org/pdf/2507.22352), [Wait for It: Latency Feedback Mechanisms for LLM Agents in VR (arXiv 2610.23336)](https://arxiv.org/pdf/2610.23336), [NYU: Why Faster AI Isn't Always Better](https://engineering.nyu.edu/news/why-faster-ai-isnt-always-better)

## 검토한 대안
- **한 요청에서 저장 + LLM 호출(F1-1 A안):** 엔드포인트 하나로 끝나지만, LLM 실패 시에도 메모는 남아야 해서 트랜잭션 경계가 복잡하고, 다시 시도용 엔드포인트가 결국 따로 필요하다.
- **비동기 + SSE:** 서버가 상태 변화를 밀어 준다. 그러나 개념 추출은 LLM 호출 한 번이라 서버가 아는 중간 상태가 "대기 → 생성 중 → 결과"뿐이고, 구조화 출력은 끝까지 받아야 스키마 검증이 가능해 중간 조각을 보여 줄 의미가 적다. nginx 버퍼링·타임아웃 설정, 연결이 스레드를 오래 잡는 문제(가상 스레드로 줄일 수 있는지 미확인), 재연결 처리가 추가된다. `00-overview.md` "2차 이후 기술 후보"의 "SSE 진행상황 표시"로 둔다.
- **LLM 스트리밍 기반 진행 표시(MVP 이후):** 제공사 API는 진행률(퍼센트)을 주지 않는다. 대신 스트리밍으로 출력이 나오는 과정을 알 수 있다.
  - Claude Messages API(`stream: true`, SSE): `message_start` → `content_block_start`/`content_block_delta`/`content_block_stop` → `message_delta`(누적 `usage`) → `message_stop`, 중간에 `ping`. thinking 요약은 `thinking_delta`. 도구 입력은 `input_json_delta`로 부분 JSON 문자열이 오며 끝난 뒤 파싱한다. ([문서](https://platform.claude.com/docs/en/build-with-claude/streaming))
  - Gemini Interactions API(`stream: true`, SSE): `interaction.created`, `interaction.status_update`(`in_progress`/`requires_action`/`completed`), `step.start`/`step.delta`/`step.stop`, `interaction.completed`, `error`. thinking 요약은 `thought_summary` 델타. 구조화 출력 스트리밍 청크는 "이어 붙이면 최종 JSON이 되는 부분 JSON 문자열"이다. 기존 `streamGenerateContent`(SSE)도 API 레퍼런스에 있다. ([스트리밍](https://ai.google.dev/gemini-api/docs/streaming), [구조화 출력](https://ai.google.dev/gemini-api/docs/structured-output), [API 레퍼런스](https://ai.google.dev/api/generate-content))
  - 활용안: JSON을 스트리밍으로 받으며 완성된 후보 수를 세어 "개념 2개 찾음…"을 보여 줄 수 있다. 다만 서버 → 브라우저 SSE가 필요하고, 검증 전 내용을 보여 주게 되며, Spring AI 2.0.x에서 스트리밍과 구조화 출력을 함께 쓰는 방법은 미확인이다.

## 아직 정하지 않은 것
- 확정 개념의 출처 표시: 저장하는 값은 클라이언트가 마지막에 보낸 값 그대로다. 남은 문제는 결정 7의 수정 비율 지표용 라벨("LLM 그대로 / LLM 후보를 고침 / 직접 추가")을 어떻게 붙일지다(클라이언트가 `origin`을 보냄 vs 서버가 원본 스냅샷과 이름을 비교). F1-3 요청 예시의 `origin` 필드는 이 결정에 따라 남기거나 뺀다
- 직접 추가한 개념의 `memoExcerpt`: 필수 여부, 메모 안에 들어 있어야 한다는 검사(E3-2 ⑤)를 적용할지
- 후보 없음 항목을 직접 추가한 개념으로 확정했을 때 하루 성공 1회를 쓴 것으로 볼지, 하루 메모 개수 제한(F1-5 차단 조건과 연결, F3에서 함께)
- F2-2 `code` 목록과 HTTP 상태, F3~F5 (머리 참고)
