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
| F1-2 | **메모 본문은 개념을 확정하기 전까지 고칠 수 있다**(상태 대기·실패·거절됨·성공(후보 없음)·성공, 12/11 수정). 확정 뒤에는 본문·개념이 잠긴다(F1-3). **후보를 받은 메모(성공)를 고치면 원본 후보 스냅샷을 버리고 상태를 "대기"로 되돌린다.** 이후 다시 추출할 수 있으며 LLM 호출 한도(F1-6 ②)를 쓴다. 확정은 성공·성공(후보 없음) 상태에서만 가능하므로 옛 본문의 후보로 확정되는 일은 없다. 수정 비율 지표(결정 7)는 확정 시점의 마지막 후보 스냅샷을 기준으로 한다. **12/11 수정 이유:** 처음(12/8)에는 성공 뒤 잠갔다(성공은 하루 1회라 고쳐도 다시 추출할 수 없고, 고친 본문과 받은 후보가 어긋남). F1-6으로 성공이 "확정"이 되면서 앞의 이유는 사라졌다. 뒤의 이유는 수정 시 후보를 버리는 것으로 해결된다. 잠가 두어도 사용자가 본문을 복사해 새 메모로 다시 추출할 수 있어(F1-5는 확정 뒤에만 작성을 막음), 확정되지 않은 메모만 쌓이고 사용성이 나빠진다. 검토한 대안: 잠금 유지(새 메모로 우회됨), 수정 없이 다시 추출만 허용(메모 보강 요구를 해결 못 함). 메서드는 **`PUT /api/v1/entries/{id}` `{ "content": "..." }`**: 지금 클라이언트가 쓸 수 있는 필드가 본문 하나뿐이므로 "쓸 수 있는 필드 전체 교체"로 보고, 상태·생성 시각·후보 같은 서버 관리 필드는 무시한다. 멱등이라 재전송에 안전하다. 수정 시 서버가 길이를 다시 검증하고 상태를 "대기"로 되돌린다. 입력 필드가 늘어 부분 수정이 필요해지면 PATCH로 바꾼다(클라이언트가 같이 배포되는 SPA 하나뿐이라 변경 비용이 작다) | 12/8 |
| F1-3 | **개념 확정은 한 번에 전부 보낸다**: `POST /api/v1/entries/{id}/concepts` `{ "concepts": [ { "name", "candidateIndex"? } ] }`(필드 의미와 출처 라벨은 F1-3a, 12/11 수정). 서버는 한 트랜잭션으로 저장하고 단계를 "개념 확정됨"으로 바꾸며, 이후 본문·개념은 잠긴다(결정 23). 개별 추가·삭제 API는 두지 않는다(부분 저장 상태 방지). 검증: 이름 앞뒤 공백 제거, 빈 이름 거부, **이름 최대 100자(LLM 후보와 같은 값, E3-2. 직접 추가하거나 고친 개념에도 적용, 12/11 추가)**, 요청 안에서 정규화 이름(결정 23 기준) 중복 거부, 1개 이상. 확정 가능 상태는 **성공**과 **성공(후보 없음)**: 후보 없음 항목도 사용자가 직접 추가한 개념으로 확정할 수 있다. **확정 개념 수 상한 = LLM 후보 상한과 같은 값(현재 4, 직접 추가분 포함 합계)**: 설정값 하나(`maxConcepts`)를 프롬프트와 확정 검증이 같이 쓴다. 평가 G에서 후보 상한을 바꾸면 확정 상한도 함께 바뀐다(두 값이 어긋나 LLM 후보를 다 받을 수 없는 상황 방지). 확인 화면에서 LLM 후보는 **빼거나 이름을 고칠 수 있다.** 후보가 이미 4개면 직접 추가하려면 하나를 빼거나, 기존 후보를 원하는 개념으로 고친다(화면에 "최대 4개" 안내, 추가 버튼 비활성화). **저장 구조:** LLM 원본 후보는 개념 행이 아니라 `study_entry`의 `jsonb` 스냅샷으로 저장하고(결정 7·11), 확정한 개념만 개념 테이블의 행이 된다(`study_entry` 1:N 개념, ERD에서 확정) | 12/8 |
| F1-3a | **확정 개념의 출처 라벨(결정 7의 수정 비율 지표용)은 서버가 정한다.** 사용자가 입력하는 필드는 `name` 하나다. 요청의 각 개념은 `name`과 선택 필드 **`candidateIndex`**(그 개념이 나온 LLM 원본 후보의 스냅샷 안 위치, 0부터)만 보낸다. 서버 판정: 참조가 없으면 **직접 추가**, 참조가 있고 정규화 이름(결정 23 기준)이 그 후보와 같으면 **그대로**, 참조가 있고 이름이 다르면 **고침**(저장 값 이름은 ERD에서 정함). 검증: 참조가 스냅샷 범위 안에 있어야 한다(후보 없음 항목은 스냅샷이 비어 있으므로 참조가 오면 거부), 두 개념이 같은 후보를 참조하면 거부(오류 코드는 F2-2). 클라이언트는 라벨 값을 직접 보낼 수 없다. 거짓 참조는 보낼 수 있지만 영향은 본인 데이터의 품질 지표뿐이다(한도·권한과 무관). 이유: 라벨을 클라이언트가 보내면 임의 값을 막을 수 없고, 서버가 이름만 비교하면 "고침"과 "직접 추가"를 구분할 수 없다(유사도 기준은 임의적이다). 서버 비용은 후보·확정 각각 최대 4개의 문자열 비교라 무시할 수준이다. **`memoExcerpt`는 확정 개념에 저장하지 않는다.** 사용자가 고치거나 보내지 않고, 기능 2·3 화면에서 쓰지 않는다. 구절은 LLM 원본 후보 스냅샷에만 남아(확인 화면 표시용) 메모 삭제 시 스냅샷과 함께 비워진다(결정 20). 그래서 E3-2 ⑤ 인용 검사는 LLM 응답에만 적용되고, 확정 요청에는 구절 관련 검증이 없다 | 12/11 |
| F1-4 | **외부에 노출하는 id = PK = UUID v7.** 순번 id는 추측이 쉬워 소유권 검사 누락이 곧바로 남의 데이터 노출로 이어지고(IDOR), 전체 건수·증가 속도가 드러난다. **id는 앱이 만든다**(Hibernate `@UuidGenerator(style = VERSION_7)`, Hibernate 7.0+ incubating. 뼈대(Spring Boot 4.1.3)의 Hibernate는 7.4.15로 확인, 12/11). **PostgreSQL은 17 유지**: `uuid` 타입은 17에도 있고, DB 함수 `uuidv7()`는 18에서 추가돼 17에는 없다. 그래서 **DB 기본값은 두지 않는다**(`id uuid PRIMARY KEY`, 수동 INSERT·시드 SQL은 id를 직접 적는다). v4가 아닌 v7인 이유: 시간순이라 B-tree 인덱스 끝에 차례로 붙어 무작위 삽입보다 인덱스 부담이 적다(생성 시각이 id에 드러나지만 화면에 어차피 보여 줌). **공통 규칙: 모든 리소스 접근에 소유권 검사 필수, 남의 리소스는 `404`.** 출처: [PG 18 릴리스 노트](https://www.postgresql.org/docs/18/release-18.html), [PG UUID 타입](https://www.postgresql.org/docs/18/datatype-uuid.html), [Hibernate UuidGenerator](https://github.com/hibernate/hibernate-orm/blob/main/hibernate-core/src/main/java/org/hibernate/annotations/UuidGenerator.java) | 12/8 |
| F1-4a | 스키마는 **Flyway SQL로만** 만든다. Hibernate가 스키마를 만들거나 바꾸지 않게 `spring.jpa.hibernate.ddl-auto`를 **`validate`로 명시**한다(시작 시 엔티티↔스키마 일치 검사만 함. PostgreSQL에서 기본값은 `none`, [Spring Boot 문서](https://docs.spring.io/spring-boot/how-to/data-initialization.html)). `jsonb` 등 특수 타입에서 검사가 맞지 않으면 `none`으로 내린다(미확인) | 12/8 |
| F1-5 | **오늘 한도 조회 엔드포인트를 둔다**(예: `GET /api/v1/me/quota` → 남은 확정·LLM 호출 횟수(F1-6, 12/11 수정), 초기화 시각(KST 자정)). 메모 작성 화면 진입 시 호출해 안내 문구·버튼 비활성화에 쓴다. **오늘 확정 1회를 이미 썼으면 메모 작성 자체를 막는다**(F1-6으로 "성공 = 확정", 12/11 수정. 서버도 `POST /api/v1/entries`에서 거부. 확정하지 못할 메모가 "대기"로 다음 날까지 남아 '오늘의 내용' 날짜 기준이 흐려지는 것을 막기 위해). 화면 표시는 편의이고 실제 차단은 서버가 매 요청 다시 검사한다(동시 요청은 F3). 응답 필드 이름·경로는 F 마무리 때 확정 | 12/8 |
| F1-6 | **하루 한도는 "개념 확정"과 "LLM 호출" 두 가지로 나눈다**(E2-1 한도 집계와 `domain-model.md` 결정 3을 대체). ① **성공 = 그날(KST) 개념을 확정함**(F1-3 요청이 성공해 단계가 "개념 확정됨"이 됨), 하루 1회(임시값). LLM 후보가 있었는지, 개념의 출처가 무엇인지와 무관하다. 후보 없음 항목을 직접 추가한 개념으로 확정해도 1회를 쓴다. 계산 근거는 `study_entry`의 확정 시각이다(컬럼은 ERD에서 정함). ② **개념 추출 LLM 호출은 결과(`SUCCESS`·`EMPTY`·`REFUSED`·`INVALID`·`TIMEOUT`·`ERROR`)와 무관하게 하루 3회**(임시값)이며, `llm_call_log`에서 계산한다. 월 비용 상한은 그대로 둔다. 이유: '오늘의 내용' 개수 제한(①)과 남용·비용 방어(②)를 분리한다. 후보만 받고 확정하지 않은 메모가 여러 개 생길 수 있지만 ②가 상한이다. ①의 판정과 차감은 확정 요청에서 하며, 동시 요청 처리는 F3에서 다룬다. 메모 상태 이름 "성공·성공(후보 없음)"은 추출 결과만 뜻하고 한도와는 무관하다 | 12/11 |
| F2-1 | **오류 응답 본문은 RFC 9457(Problem Details for HTTP APIs) 형식으로 통일한다.** 표준 필드 `type`·`title`·`status`·`detail`·`instance`에 확장 필드 **`code`(필수)** 를 둔다. 프론트는 `status`나 `detail` 문구가 아니라 **`code`로 분기**한다. 오류마다 필요한 값(예: 한도 초과의 `resetAt`, 12/11 예시 수정)은 확장 필드로 덧붙인다. 구현: Spring `ProblemDetail`을 `@ExceptionHandler`에서 반환하고(`application/problem+json`, `instance`는 요청 경로로 자동), 확장 필드는 `setProperty("code", ...)`로 넣는다(JSON 최상위로 펼쳐짐). **`spring.mvc.problemdetails.enabled=true`** 를 켜 프레임워크 기본 오류(405, 415, 본문 파싱 실패 등)도 같은 형식으로 낸다(기본값 `false`). **Spring Security 필터에서 나는 401·403**은 `@ExceptionHandler`까지 오지 않으므로 `AuthenticationEntryPoint`·`AccessDeniedHandler`에서 같은 형식으로 쓴다(구현 방법은 인증 구현 때 확인, 미확인). 이유: 직접 정한 형식은 결국 비슷한 구조를 새로 만들고 프레임워크 오류 변환도 직접 해야 한다. 표준이라 처음 보는 사람도 구조를 안다. `code` 목록과 HTTP 상태는 F2-2. 출처: [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457), [Spring Framework: Error Responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html), [Spring Boot: Error Handling](https://docs.spring.io/spring-boot/reference/web/servlet.html) | 12/11 |
| F2-2a | **HTTP 상태 클래스의 기준.** **2xx = 요청이 처리되어 결과가 기록됨**, **4xx = 요청을 거부함**(아무것도 바뀌지 않음, 요청을 바꾸거나 기다려야 함), **5xx = 우리 서버 고장**(아무것도 바뀌지 않음, 트랜잭션 롤백, 우리가 고쳐야 함). 따라서 **개념 추출 요청은 LLM 결과와 상관없이 `200`** 이다(성공·후보 없음·거절·스키마 위반·타임아웃·제공사 오류 모두). 호출 차감·`llm_call_log` 기록·메모 상태 변경이 이미 일어났기 때문이다. 응답의 결과 필드는 메모 상태와 같은 4가지(성공·후보 없음·거절·실패)로 준다. 스키마 위반·타임아웃·제공사 오류는 사용자에게 모두 "다시 시도"라 실패 하나로 묶고, 세부 구분은 `llm_call_log`에만 남긴다(값 이름은 F 마무리 때 응답 형식과 함께). 이유: 상태 코드는 본문을 읽지 않는 범용 장치(브라우저, nginx 로그, 모니터링, 5xx를 자동 재시도하는 클라이언트 라이브러리)가 보는 신호다. LLM 실패를 5xx로 주면 그런 장치가 사용자 모르게 다시 요청해 호출 한도를 깎을 수 있어 E3-1(자동 재시도 없음)과 충돌한다. 또 5xx 비율이 "우리 시스템 고장"만 뜻하게 되어 제공사가 불안정한 것과 섞이지 않는다. LLM 실패율은 `llm_call_log`로 본다. 검토한 대안: LLM 실패를 `502`·`504` 등 오류 상태로 주기(관례에 가깝지만, 상태가 바뀌고 시도가 차감된 오류 응답이 생기고, nginx가 낸 504와 구분이 어려움). 근거: RFC 9110 15절(상태 코드 = 요청 처리 결과). 요청을 "후보를 달라"가 아니라 "추출을 한 번 시도하고 기록하라"로 본 해석이다 | 12/11 |
| F2-2b | **입력 검증 실패는 `400 VALIDATION_FAILED` 하나에 세부 목록 `errors[]`를 붙인다**: `{ "code": "VALIDATION_FAILED", "errors": [ { "field": "concepts[1].name", "reason": "TOO_LONG", "max": 100 } ] }`. 여러 필드의 오류를 한 번에 돌려준다. 형식 오류(JSON 깨짐, 타입 불일치)와 규칙 위반(길이, 개수)을 모두 `400`으로 한다. 프론트가 `code`로 분기하므로 `422`로 나눠도 얻는 것이 없다. 이 검사들은 프론트도 같은 값으로 먼저 막으므로(E4-3) 서버 검사는 마지막 방어선이다. `reason` 값 목록은 구현하면서 이 문서에 추가한다. 검토한 대안: 실패마다 최상위 코드(`MEMO_TOO_SHORT` 등)를 두기(코드가 많아지고 한 번에 하나만 알림) | 12/11 |
| F3-1 | **메모 상태에 "추출 중"을 추가하고, 상태 전이는 조건부 UPDATE로 한다.** 추출 요청은 ① 짧은 트랜잭션에서 `UPDATE study_entry SET status='추출 중' WHERE id=? AND user_id=? AND status IN (대기, 실패, 거절됨, 성공(후보 없음))`, 바뀐 행이 0개면 `409 ENTRY_STATE_CONFLICT` → ② **트랜잭션 밖에서 LLM 호출**과 응답 검증 → ③ 짧은 트랜잭션에서 결과 저장, 상태 변경. 메모 수정(`PUT`)과 확정도 같은 방식의 조건부 UPDATE로 처리한다. 그래서 "추출 중"인 메모의 수정·확정·추가 추출은 409로 거부되고, 확정 요청이 두 번 와도 두 번째는 409를 받는다(프론트는 409에서 메모를 다시 불러와 "이미 확정됨"을 그리므로 결과적으로 멱등). **메모에 "현재 추출 id"(진행 중이거나 마지막으로 끝난 추출의 `llm_call_log` id)를 저장한다.** ①에서 내 로그 id를 적고, ③은 `WHERE status='추출 중' AND 현재 추출 id = 내 로그 id`일 때만 결과를 쓴다(만료 뒤 새 추출이 시작됐는데 옛 요청이 늦게 도착해 덮어쓰는 것을 막음). 이 값은 F3-3의 `extractionId` 비교에도 쓴다. **"추출 중"에 갇힌 메모**(②에서 서버가 죽은 경우)는 "추출 중"이 된 지 N분(타임아웃 값 + 여유, F4에서 정함)이 지나면 **읽을 때 실패로 판정**한다(스케줄러 없음). 판정된 메모는 ①의 허용 상태에 포함된다. **LLM 호출을 트랜잭션 밖에 두는 이유:** 외부 호출과 그 비용은 롤백으로 되돌릴 수 없어 트랜잭션 안에 넣어도 원자성 이득이 없다. 넣으면 호출하는 수 초 동안 DB 연결과 F3-2의 사용자 행 잠금을 잡는다. 같은 이유로 호출 기록(로그 행)은 호출 **전에** 커밋한다(F3-2). **프론트는 보조로 막는다**: 요청 중에는 버튼을 비활성화해 중복 클릭을 막는다. 최종 판정은 백엔드가 한다(네트워크 재전송, 탭 두 개는 프론트가 막지 못함). 구현: Tx 구간은 `TransactionTemplate.execute(...)`로 감싸거나 별도 빈의 `@Transactional` 메서드로 둔다. 같은 클래스 안의 자기 호출에는 `@Transactional`이 적용되지 않는다([Spring 문서](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html)). 검토한 대안: 프론트 버튼만 막기(재전송·다중 탭 못 막음), `Idempotency-Key` 헤더(저장 테이블·만료 처리 필요. 우리 요청은 모두 메모 상태라는 자연스러운 기준이 있어 조건부 UPDATE로 충분), 긴 트랜잭션 + `SELECT … FOR UPDATE`로 LLM 호출 동안 잠금(연결 점유). 흐름은 아래 "F3 추출 요청 흐름" | 12/11 |
| F3-1a | **`spring.jpa.open-in-view=false`를 명시한다.** Spring Boot는 웹 앱에서 기본값이 `true`이고, 요청 전체 동안 EntityManager를 스레드에 묶는다([Spring Boot 문서](https://docs.spring.io/spring-boot/reference/data/sql.html)). 이 상태에서는 Tx1 커밋 뒤에도 DB 연결이 요청이 끝날 때까지 반납되지 않아, F3-1의 "LLM 호출 동안 DB 연결 없음"이 깨질 수 있다고 알려져 있다(Hibernate 연결 반납 방식에 따름, 구현 때 확인, 미확인). SPA라 서버가 화면을 그리지 않고 컨트롤러는 DTO만 반환하므로 끄더라도 잃을 것이 없다 | 12/11 |
| F3-2 | **한도를 쓰는 요청은 사용자 행을 잠근 짧은 트랜잭션 안에서 검사와 기록을 함께 한다.** 추출 Tx1: `SELECT … FROM users WHERE id=? FOR UPDATE` → 오늘 `llm_call_log` 행 수 < 3 확인(아니면 `429 DAILY_LLM_CALL_LIMIT`) → 이번 달 비용 합계 < 상한 확인(아니면 `429 MONTHLY_COST_LIMIT`) → **`llm_call_log`에 '진행 중' 행을 미리 INSERT** → 메모 조건부 UPDATE(F3-1) → COMMIT. Tx2에서 그 로그 행을 결과로 UPDATE한다. 확정: 사용자 행 `FOR UPDATE` → 오늘 확정 수 < 1 확인(아니면 `429 DAILY_CONFIRM_LIMIT`) → 메모 조건부 UPDATE + 개념 INSERT → COMMIT(LLM 호출이 없어 트랜잭션 하나). **잠금 종류:** DB의 행 수준 비관적 잠금이다. 그 사용자 행 하나만 잠그고, 같은 행에 `FOR UPDATE`·`UPDATE`·`DELETE`하려는 다른 트랜잭션만 커밋까지 기다리게 한다. 일반 `SELECT`는 막지 않는다(MVCC). 잠그는 시간은 수 ms이고, LLM 호출 동안에는 잡지 않는다. 사용자 행을 고치지는 않으며 "이 사용자의 한도 작업은 한 줄로" 서게 하는 번호표 역할만 한다. PostgreSQL 기본 격리 수준 READ COMMITTED에서는 문장마다 최신 커밋을 읽으므로, 잠금을 기다린 요청은 앞 요청이 커밋한 로그 행까지 포함해 센다. JPA는 `@Lock(LockModeType.PESSIMISTIC_WRITE)`를 쓴다(생성되는 SQL은 구현 때 확인, 미확인). 로그 INSERT의 외래 키 검사가 사용자 행에 거는 `FOR KEY SHARE`와 충돌해 같은 사용자의 다른 INSERT가 수 ms 기다릴 수 있다. 피하려면 `FOR NO KEY UPDATE`를 쓴다(구현 때 선택). **로그 행을 호출 전에 넣는 이유:** 두 번째 요청이 첫 요청의 호출을 이미 센 상태에서 검사한다. E3-1의 "호출 1번 = 로그 1행"과 결정 4(카운터 없이 로그에서 계산)는 그대로다. 서버가 죽어 '진행 중'으로 남은 행도 시도로 센다(사용자에게는 손해지만 한도·비용 쪽으로 안전). 만료 판정은 F3-1과 같은 기준이다. **월 비용 상한은 진행 중인 호출만큼 초과를 허용한다**: 비용은 호출이 끝나야 알 수 있고, 동시 호출은 많아야 사용자 수 × 1건이라 초과액은 몇 센트 수준이다. 메모 작성(`POST /entries`)의 확정 한도 검사(F1-5)는 잠그지 않는다(화면 안내 성격이고 실제 문은 확정 요청이 지킨다). 검토한 대안: `SERIALIZABLE` 격리(실패한 쪽 재시도 코드 필요, 감지 범위 예측 어려움), PostgreSQL advisory lock(동작은 같으나 덜 익숙함), 카운터 테이블 조건부 증가(결정 4 변경 필요) | 12/11 |

## F2-2 `code` 목록 (12/11)
F2-2a·F2-2b에 따른 목록이다. 기능 1 API 기준이며, 구현하면서 생기는 코드는 여기에 추가한다. `type`은 기본값 `about:blank`로 둔다(코드별 문서 URL을 만들지 않음). `title`은 코드마다 고정한 짧은 문구다. 사용자에게 보여 줄 문장은 프론트가 `code`로 고른다. `detail`은 디버깅용이며 메모 본문을 넣지 않는다.

| HTTP | `code` | 상황 | 확장 필드 |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | 메모 길이(30~2,000자), 개념 이름(공백·100자), 개념 개수(1~4), 정규화 이름 중복, `candidateIndex` 범위 벗어남·중복 참조 | `errors[]`: `field`, `reason`, 필요 시 `min`·`max` |
| 400 | `MALFORMED_REQUEST` | JSON 파싱 실패, 타입 불일치, 필수 필드 없음(프레임워크 오류) | — |
| 401 | `UNAUTHENTICATED` | 세션 없음, 만료(비활동 7일, 절대 30일), 탈퇴 처리 중 | — |
| 403 | `CSRF_TOKEN_INVALID` | CSRF 토큰 없음 또는 불일치(D2-5) | — |
| 404 | `NOT_FOUND` | 리소스 없음, 그리고 남의 리소스(F1-4: 존재 여부를 드러내지 않음) | — |
| 405 | `METHOD_NOT_ALLOWED` | 프레임워크 오류 | — |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 프레임워크 오류 | — |
| 409 | `ENTRY_STATE_CONFLICT` | 지금 메모 상태에서 할 수 없는 요청(확정 뒤 수정, 확정 가능 상태가 아닌데 확정, 이미 확정된 메모에 추출, "추출 중"인 메모에 수정·확정·추출(F3-1)). 상태별로 코드를 나누지 않는다: 프론트의 대응은 어느 경우든 "메모를 다시 불러와 현재 상태대로 그리기" 하나다 | `entryStatus`(현재 상태) |
| 429 | `DAILY_CONFIRM_LIMIT` | 오늘 확정 1회를 이미 씀(메모 작성·확정 요청, F1-5·F1-6) | `resetAt`(다음 KST 자정) |
| 429 | `DAILY_LLM_CALL_LIMIT` | 오늘 LLM 호출 3회를 다 씀(추출 요청) | `resetAt` |
| 429 | `MONTHLY_COST_LIMIT` | 월 비용 상한 도달(서비스 전체) | `resetAt`(다음 달 1일) |
| 500 | `INTERNAL_ERROR` | 예상 못 한 오류. `detail`에 내부 정보를 넣지 않음 | 요청 ID(로그와 맞춰 보기용) |

- 한도에 `429`를 쓰는 이유: 할당량 초과에 쓰는 관례적인 상태이고, "시간이 지나면 풀린다"는 뜻이 담긴다. `403`·`409`는 그 뜻이 없다. 월 비용 상한에 `503`도 검토했지만 사용자에게는 "지금은 못 쓴다"로 같아 `429`로 묶었다.
- 가입(`/api/signup`)의 초대 코드 오류는 인증 구현 때 이 목록에 추가한다.
- 미확인(구현 때 확인): ① `spring.mvc.problemdetails.enabled=true`가 만드는 프레임워크 오류(405·415·파싱 실패)에 `code`를 붙이는 방법. Spring의 기본 예외 처리 클래스를 상속해 덮어쓰는 방식으로 보이나 Spring Framework 7 기준 확인 안 함. ② nginx가 직접 만드는 오류(속도 제한, 업스트림 타임아웃, 앱이 내려간 경우의 `502`)는 기본이 HTML 본문이고 `limit_req`의 기본 상태는 `503`으로 알고 있다. 프론트는 `application/problem+json`이 아닌 오류 응답도 처리해야 한다("잠시 후 다시 시도"). nginx에서 JSON 본문으로 바꿀지는 배포 설정 때 정한다. ③ `resetAt` 형식(`+09:00` 붙인 ISO-8601 vs UTC)은 F 마무리 때 날짜·시각 공통 규칙과 함께 정한다.

## F3 추출 요청 흐름 (12/11)
F3-1·F3-1a·F3-2를 합친 흐름이다. `ExtractionService.extract`는 `@Transactional`이 아니며, Tx1·Tx2만 트랜잭션이다.

```
HTTP 요청 ──▶ Controller ──▶ ExtractionService.extract(entryId)   (@Transactional 아님)
 ┌ Tx1 (수 ms) ─────────────────────────────────────────────────────────────┐
 │ BEGIN                                                                    │
 │ SELECT … FROM users WHERE id=? FOR UPDATE        ← 사용자 행 잠금 (F3-2)    │
 │ SELECT count(*) FROM llm_call_log (오늘, KST)     → 3 이상이면 429          │
 │ SELECT sum(cost) FROM llm_call_log (이번 달)      → 상한 이상이면 429         │
 │ INSERT llm_call_log (status=IN_PROGRESS)          ← 호출 전에 차감          │
 │ UPDATE study_entry SET status='추출 중', 현재 추출 id=내 로그 id             │
 │   WHERE id=? AND user_id=? AND status IN (대기, 실패, 거절됨, 후보 없음)     │
 │   → 0행이면 ROLLBACK + 409 (로그 INSERT도 함께 취소)                        │
 │ COMMIT                                            ← 잠금 해제, 연결 반납     │
 └──────────────────────────────────────────────────────────────────────────┘
 ┌ 트랜잭션 없음, DB 연결 없음 (F3-1a) ───────────────────────────────────────┐
 │ Spring AI ChatClient 호출 (수 초, 타임아웃은 F4)                            │
 │ 응답 검증 E3-2 ①~⑦ (메모리 안)                                              │
 └──────────────────────────────────────────────────────────────────────────┘
 ┌ Tx2 (수 ms) ─────────────────────────────────────────────────────────────┐
 │ BEGIN                                                                    │
 │ UPDATE llm_call_log SET status=결과, 지연, 토큰, 비용                       │
 │ UPDATE study_entry SET status=결과, 후보 스냅샷=…                           │
 │   WHERE id=? AND status='추출 중' AND 현재 추출 id=내 로그 id               │
 │ COMMIT                                                                   │
 └──────────────────────────────────────────────────────────────────────────┘
 ──▶ 200 { status, candidates, … } (F2-2a)
```

동시 요청 예시(오늘 호출 2회를 쓴 사용자가 메모 X·Y를 두 탭에서 동시에 추출):
```
시간  요청 A (메모 X)                         요청 B (메모 Y)
t1    BEGIN; users FOR UPDATE ✔
t2    count = 2 → 통과                        BEGIN; users FOR UPDATE ⏳ 대기
t3    INSERT llm_call_log (IN_PROGRESS)       ⏳
t4    UPDATE 메모 X → '추출 중'                ⏳
t5    COMMIT → 잠금 해제                       ✔ 잠금 획득
t6    ── LLM 호출 (트랜잭션 밖) ──             count = 3 (A의 행이 보임)
t7                                            ROLLBACK → 429 DAILY_LLM_CALL_LIMIT
```
잠금이 없으면 t2 즈음 둘 다 `count = 2`를 읽고 통과해 하루 4회가 된다.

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
- F1-2에서 덮어쓴 이전 후보 스냅샷을 남길지(ERD에서 정함). `llm_call_log`에는 호출 기록만 있고 후보 내용은 없다. 남기면 결정 20의 메모 삭제 시 비우는 대상에 들어간다
- F3-3 옛 후보를 보고 확정하는 문제: 확인 화면이 옛 후보를 보고 있는 동안 메모가 수정·재추출되면, 확정 요청의 `candidateIndex`가 새 스냅샷을 가리킨다. 에이전트 제안은 확정 요청에 `extractionId`(보고 있는 후보를 만든 추출의 `llm_call_log` id)를 넣는 것이다. 서버는 메모의 "현재 추출 id"(F3-1)와 비교해 다르면 409를 준다. 대안은 `ETag` + `If-Match` → `412`
- F3-4 메모 중복 저장(`POST /entries` 두 번 도착): 에이전트 제안은 서버 장치 없이 프론트 버튼 비활성화만 두는 것이다(피해가 "대기" 메모 하나). 남은 메모를 사용자가 지울 수 있는지(메모 삭제 API)는 기능 1 범위에서 따로 확인한다
- "성공"(후보 1~4개) 메모를 고치지 않고 다시 추출하게 할지(후보 다시 뽑기). LLM 출력은 같은 입력에도 달라질 수 있다(`temperature`가 0이어도 완전한 재현은 보장되지 않는 것으로 알려짐, 제공사별 보장은 모델 확정 후 확인, 미확인). 허용하면 호출 한도를 쓰고, 수정 비율 지표가 다시 뽑은 결과 기준이 된다(다시 뽑은 횟수는 `llm_call_log`로 셀 수 있음). 결정에 따라 `ENTRY_STATE_CONFLICT` 조건 하나가 바뀐다. 결과가 얼마나 흔들리는지는 평가 G에서 같은 메모를 여러 번 돌려 확인한다
- F4~F5 (머리 참고)
