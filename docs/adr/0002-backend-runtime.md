# ADR 0002: 백엔드 런타임·프레임워크 버전

- 상태: **확정** (2026-12-02)
- 날짜: 2026-12-02
- 관련: ADR 0001(스택), `docs/design/domain-model.md`

## 결정
| 항목 | 결정 | 최소 패치 기준 |
|---|---|---|
| 언어 | Java | — |
| JDK | **21 (LTS)**, OpenJDK 빌드(Eclipse Temurin) | **21.0.13.1 이상** (Java4Shell, CVE-2026-114938 수정) |
| 프레임워크 | **Spring Boot 4.1.x** | 4.1.3 이상 (12/2 기준 최신) |
| LLM 연동 | **Spring AI 2.0.x** | **2.0.3 이상** (공지 9건 수정) |
| 빌드 도구 | **Gradle (Groovy DSL)**, Gradle 8.14 이상 또는 9.x | 래퍼(`gradlew`) 커밋 |
| 데이터 접근 | JPA (+ Flyway, PostgreSQL은 ADR 0001·domain-model 참고) | — |
| 보안 라이브러리 | Spring Security를 쓸 경우 7.1.x | **7.1.3 이상** |

패치 기준은 2026-12-02에 공지 페이지에서 확인한 값이다. 빌드 파일을 만들 때 다시 최신 패치를 확인한다.

## 이유
- **Java:** Java 경험이 있고 Kotlin은 이번 4주에 학습 비용을 감수할 이유가 없다(12/1 결정).
- **Java 21:** LTS이며 Spring Boot 4.1의 지원 범위(Java 17 이상) 안에 있다. 지원 기간은 Oracle 기준 기본 지원 2028-09, 연장 지원 2031-09이고, Temurin은 Red Hat 표 기준 2029-12-31까지다(Adoptium 커뮤니티 약속과는 별개). 프로젝트 기간(~12/23)을 충분히 넘긴다. 17은 얻는 것이 없고, 25는 Spring AI와 주변 라이브러리의 호환을 확인하지 못했다(미확인).
- **Spring Boot 4.1.x:** Spring AI 2.0.x가 Boot 4.0.x와 4.1.x를 지원하므로 그중 최신 라인을 택한다.
- **Spring AI 2.0.x:** 모델이 미정이고 후보가 4개라 제공사 교체가 쉬워야 한다. 구조화 출력(Java 객체 변환)과 스키마 검증·재시도 기능이 있다. 2.0.3이 보안 공지 9건의 수정을 포함하는 첫 OSS 패치이므로 2.0.3 이상을 쓴다. 2.1.x는 Boot 4.2 기반이라고 안내돼 있어(2.1.0 GA 공지) 이번에는 쓰지 않는다.
- **Gradle:** 이 규모에서는 Maven과 기술적으로 결정적인 차이가 없다. 설정이 간결하고, Spring Boot 공식 예시가 Gradle(Groovy)로 제공되며, 이번에 경험을 쌓는 목적에 맞다.
- **JPA:** 사용자 선택(12/2).

## 고려한 대안
- Kotlin: 학습 비용 때문에 제외.
- Java 17 / Java 25: 위 이유로 제외.
- Spring Boot 4.0.x: Spring AI가 지원하지만 최신 라인이 아니라 제외.
- Spring AI 2.1.x: Boot 4.2 기반이라 제외.
- Spring AI 없이 제공사 SDK·HTTP 직접 호출: 제공사 교체 비용이 커서 제외. 시도별 로그·재시도 통제가 필요하면 재검토한다(아래).
- Maven: 기능상 동등. 위 이유로 Gradle 선택.

## 확인한 보안 공지 (2026-12-02 기준)
- **Java4Shell (CVE-2026-114938):** x86-64 HotSpot의 Base64 디코더 결함. 패치되지 않은 17.0.6 이상(21, 25, 27 포함)에서 **AVX-512 VBMI를 지원하는 x86-64 CPU**일 때 영향. ARM64와 해당 명령이 없는 x86은 영향 없음. Temurin 수정판은 **21.0.13.1(jdk-21.0.13.1+2), 2026-11-27 공개**(Adoptium 공지). 임시 완화는 `-XX:-UseBASE64Intrinsics`(재시작 필요, 패치 대체 불가). 악용 사례는 11/17 시점에 보고되지 않았다.
- **Spring AI (11/19 공지 9건, 모두 2.0.3에서 수정):** HIGH 5건(TikaDocumentReader 메모리 DoS, FilterExpressionTextParser 재귀 DoS, CoherenceVectorStore 필터 우회, ExtractedTextFormatter 정규식 DoS, RedisFilterExpressionConverter 인젝션·테넌트 우회), MEDIUM 2건(PDF 리더 OOM, RedisChatMemoryRepository 인젝션), LOW 2건(Bedrock SSRF 차단 목록, 프롬프트 로그). 대부분 벡터 스토어·문서 리더 같은 **MVP에서 쓰지 않을 기능**이지만, 프롬프트 전문이 WARN 로그에 남는 문제(CVE-2026-59337)는 "메모 본문을 로그에 남기지 않는다" 규칙과 직접 관련이 있어 2.0.3 이상이 필수다.
- **Spring Security (11/19 공지 4건, 모두 7.1.3에서 수정):** CVE-2026-59273(SpEL 평가, MEDIUM), 59329(LOW), 59331(RSocket, HIGH), 59333(IP CIDR 매칭이 주소 체계를 무시, HIGH, 7.1.0~7.1.2만 해당).

## 트레이드오프
- Spring Boot 4는 새 메이저 라인이라 일부 서드파티 라이브러리 호환이 늦을 수 있다(미확인, 의존성을 추가할 때 확인).
- Spring AI에 보안 공지가 한꺼번에 많이 나왔다. 패치 추종이 필요하다(Dependabot, 이미지 재빌드).
- Spring AI가 재시도를 내부에서 하면 시도별 로그·실패 원문 저장(domain-model 결정 10, 14)이 어려울 수 있다. → 12/3 결정: Spring AI의 HTTP 재시도와 검증 재시도를 끄고 재시도는 우리 코드가 통제한다(`design/llm-concept-extraction.md` E3-1). 이 조건으로 "Spring AI 없이 직접 호출" 재검토 조건은 발동하지 않는다.
- Gradle은 스크립트가 길어지면 디버깅이 어렵고, 빌드 시 JVM 메모리를 쓴다(작은 EC2에서 직접 빌드하면 부담 가능, 측정하지 않음). 이미지 빌드는 CI에서 하는 방향으로 간다.

## 재검토 조건
- Spring AI의 재시도·로그 구조가 시도별 기록 요구를 만족하지 못할 때
- Java 25 또는 Boot 4.2 + Spring AI 2.1로 올릴 이유가 생길 때
- 새 JDK 보안 공지가 21을 직접 겨냥할 때

## 운영 규칙 (이 ADR에서 확정)
- JDK는 위 최소 패치 이상만 쓴다. Docker 베이스 이미지 태그는 Docker Hub에서 확인해서 고른다(태그 형식은 확인하지 못했다, 미확인).
- 빌드 파일을 만든 뒤 `gradlew dependencies`로 `spring-security-*`가 7.1.3 이상인지 확인하고, 아니면 버전을 명시한다. Spring Boot 4.1.3이 관리하는 Spring Security 버전은 공지에 적혀 있지 않았다(미확인).
- 첫 배포 전 EC2의 CPU가 AVX-512 VBMI를 지원하는지 확인한다(`grep -o avx512_vbmi /proc/cpuinfo`). 지원하면 수정된 JDK가 필수이며, 인스턴스 종류별 지원 여부는 확인하지 못했다(미확인).
- 이미지 재빌드 주기와 Dependabot 처리 기준은 `design/security-privacy.md`에서 정한다(첫 배포 전).

## 아직 확인하지 못한 것
- Spring AI 2.0.3이 요구하는 Spring Boot 정확한 하한(2.0.x가 4.0.x, 4.1.x를 지원한다는 것까지만 확인)
- 2.1.0 GA 공지에 함께 나열된 추가 공지 4건(CVE-2026-59369, 59415, 59417, 59442)은 열어 보지 못했다
- `spring.io/security` 목록은 첫 페이지만 확인했다(Spring Framework·Spring Boot 자체 공지는 첫 페이지에 없었다)
- Spring Boot 4.1.3 릴리스 노트에서 관리하는 Spring Security·Tomcat 버전
- Java 25와 Spring AI 2.0.x의 호환
