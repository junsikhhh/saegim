# ADR 0004: 브랜치 전략·머지 방식·커밋 컨벤션

- 상태: **확정** (2026-12-03)
- 날짜: 2026-12-03
- 관련: `AGENTS.md` "작업 방식", `.github/pull_request_template.md`
- 번호: 0003은 `docs/README.md`에서 도메인·HTTPS·예산 ADR용으로 잡아 두었으므로 이 결정은 0004로 남긴다. ADR 번호는 식별자이며 순서 외의 의미는 없다.

## 결정
| 항목 | 결정 |
|---|---|
| 브랜치 전략 | **GitHub Flow.** `main` 하나만 오래 살고 언제든 배포 가능한 상태로 둔다. 작업은 `main`에서 딴 짧은 브랜치에서 하고 PR로만 머지한다 |
| 머지 방식 | **Squash merge.** squash 커밋 제목은 PR 제목, 본문은 PR 설명으로 한다 |
| 커밋 컨벤션 | **Conventional Commits 1.0.0.** type은 영문, 요약은 한국어 |

### 브랜치 이름
`<접두어>/<짧은-설명>` (예: `design/topics-b-to-e`, `feat/memo-save`, `chore/git-workflow`)

| 접두어 | 쓰는 곳 | PR 종류 |
|---|---|---|
| `design` | 설계 문서·ADR | 설계 |
| `feat`, `fix`, `refactor`, `test` | 코드 | 구현 |
| `chore` | 빌드·CI·배포·저장소 설정 | 운영 |

한 브랜치는 한 종류, 한 도구(Claude Code 또는 Codex)만 쓴다(기존 규칙). squash로 커밋이 하나로 합쳐지므로 이 규칙이 커밋의 의미를 지킨다.

### 커밋 메시지 형식
```
<type>(<scope>): <한국어 요약, 명사형 끝맺음>

<왜 바꿨는지 + 무엇이 바뀌었는지>

<꼬리말: Co-Authored-By 등>
```
- **type:** `feat`(기능), `fix`(버그 수정), `docs`(문서·설계), `refactor`(동작 변화 없는 구조 변경), `test`, `build`(빌드·의존성), `ci`, `chore`(그 밖의 저장소 관리). 필요하면 `perf`, `revert`.
- **scope(선택):** `auth`, `memo`, `concept`, `llm`, `recap`, `deploy` 등 기능·영역 이름.
- 이 형식은 **PR 제목에 반드시** 지킨다(squash 커밋 제목이 된다). 브랜치 안의 커밋도 같은 형식으로 쓰되, 어차피 합쳐지므로 작업 중 커밋까지 엄격하게 맞추지 않아도 된다.
- PR 설명은 `.github/pull_request_template.md`를 채우고 안내 주석을 지운다. 설명이 그대로 `main`의 커밋 본문이 된다.

## 이유
- **1인 4주 프로젝트다.** 개발자가 한 명이고 스테이징 환경 없이 EC2 한 대에 배포한다. develop 브랜치가 주는 통합 버퍼와 배포 게이트는 PR마다 CI를 돌리는 것과 배포 트리거(아래 미정 항목)로 대신할 수 있고, 두 번 PR을 거치는 비용만 남는다.
- **커밋 하나 = PR 하나 = 의미 하나.** 에이전트로 작업하면 작업 중 커밋이 잘게 쪼개진다. squash하면 `main`에는 PR 단위 커밋만 남고, PR 템플릿의 "왜·바뀐 결정·미확인" 내용이 커밋 본문으로 `git log`에 남는다.
- **squash와 GitHub Flow가 맞물린다.** 오래 사는 브랜치(develop)를 squash로 머지하면 `main`과 이력이 갈라져 다음 머지 때 같은 커밋이 다시 뜨거나 충돌한다. 짧은 브랜치만 쓰면 이 문제가 없다.
- **Conventional Commits:** 저장소가 이미 `docs:`, `chore:` 접두어를 쓰고 있다. 가장 널리 쓰이는 명세라 에이전트와 사람이 같은 규칙을 공유하기 쉽다.

## 고려한 대안
- **git-flow(main + develop + 기능 브랜치):** 이전 프로젝트에서 쓴 방식. 대응하는 환경(개발 서버)이나 여러 명의 통합이 없어 이점이 작고, develop → main은 merge commit, 기능 → develop은 squash로 규칙이 두 벌이 된다.
- **Merge commit:** 브랜치 커밋이 모두 남는다. `git log --first-parent`로 PR 단위로 볼 수 있지만, 작업 중 커밋이 `main`에 영구히 남고 모든 커밋이 컨벤션을 지켜야 한다.
- **Rebase merge:** 이력은 일렬이지만 PR 경계가 사라진다.
- **커밋 형식:** Google eng-practices의 CL 설명 가이드(첫 줄 요약 + 본문에 무엇·왜), Git·Linux 커널 방식(`서브시스템: 요약`, 50/72). 본문에 "왜"를 쓰는 원칙은 받아들이고, 접두어는 Conventional Commits를 쓴다.

## 트레이드오프
- `main`에서 브랜치 안의 개별 커밋 기록이 사라진다(PR 페이지에서는 볼 수 있다).
- 성격이 다른 변경을 한 브랜치에 넣으면 한 커밋으로 섞인다. 브랜치를 목적별로 나눠야 한다.
- 머지 전 브랜치 위에 다른 브랜치를 쌓으면, 아래 브랜치가 squash된 뒤 위 브랜치를 rebase해야 한다.
- commitlint 같은 자동 검사는 두지 않는다. 형식은 PR 제목을 볼 때 사람이 확인한다.

## 재검토 조건
- 협업 개발자가 생길 때
- 스테이징 같은 별도 환경이 생기거나 릴리스 주기를 따로 관리해야 할 때
- 릴리스 노트·버전 자동화(semantic-release 등)가 필요해질 때

## 운영 규칙 (이 ADR에서 확정)
- `main`에 직접 커밋하거나 push하지 않는다. 모든 변경은 브랜치 → PR → squash merge(아래 보호 규칙으로 강제).
- **머지는 사람(저장소 주인)이 한다.** 에이전트는 브랜치·커밋·PR 생성, CI 실패 수정, 리뷰 반영까지만 하고 머지하지 않는다. 이유: 머지는 승인(확정)이고, squash에서는 머지하는 순간 PR 제목·설명이 `main`의 커밋 메시지로 굳는다.
- 머지한 브랜치는 삭제한다(자동 삭제 설정).
- 저장소 설정(**적용, 12/3**): squash merge만 허용(merge commit·rebase merge 끔), squash 커밋 제목 = PR 제목, 본문 = PR 설명, 머지 후 브랜치 자동 삭제.
- `main` 보호 규칙(ruleset "main 보호", **적용, 12/3**): PR 필수(승인 수 0. 1인 저장소라 자기 PR을 스스로 승인할 수 없음), 머지 방식 squash만, force push 금지, 삭제 금지, 우회 허용 없음. 공개 저장소라 무료 요금제에서 쓸 수 있다. **CI가 생기면 "CI 통과 필수"를 추가한다.**

## 아직 결정하지 않은 것
- 배포 트리거: `main`에 태그(`v0.x.y`)를 붙일 때 배포할지, 수동 실행 워크플로로 배포할지 → P3 배포 설계(2주차 첫 배포 전)
- PR 설명의 안내 주석(HTML 주석)을 지우지 않았을 때 squash 커밋 본문에 그대로 남는지(미확인, 첫 squash merge 때 확인)
- ruleset의 `require_extra_approval_for_unattributed_changes`(GitHub가 기본값 `true`로 넣음)가 무엇을 막는지(미확인). 적용 직후 두 PR 모두 머지 가능 상태(`CLEAN`)인 것은 확인했다
