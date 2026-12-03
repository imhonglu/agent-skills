# agent-skills

여러 프로젝트에서 재사용하는 에이전트 스킬 모음입니다. [skills CLI](https://github.com/vercel-labs/skills)로 설치하고 `skills-lock.json`으로 버전을 관리합니다.

## 설치

전체 13개 스킬을 프로젝트에 설치합니다(`.agents/skills/` 정본, `.claude/skills/` 심볼릭 링크, `skills-lock.json` 갱신).

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code
```

필요한 스킬만 골라 설치할 때는 `--skill`을 지정합니다.

```sh
npx skills add imhonglu/agent-skills --skill code-architecture --skill typescript --skill testing -a universal -a claude-code
```

설치된 스킬을 최신 커밋으로 갱신합니다.

```sh
npx -y skills update -p -y
```

## 포함 스킬 (관심사별 13개)

| 관심사 축 | 스킬 | 핵심 소유 경계 |
| --- | --- | --- |
| **구조·배치** | `code-architecture` | 도메인 경계·의존 방향 + 언어 무관 모듈·디렉터리 배치(단일 진입 파일, `<domain>/types/`·`testing/`, 단일 배럴) |
| **언어 구현** | `typescript` | TypeScript 타입·비동기·오류·TSDoc·`exports`/`tsconfig`/빌드 구성 |
| **설정·도구** | `config-authoring` | 기본값 생략(Defaults-First), 비기본 설정 목적·유지 이유·공식 링크 주석, 버전·잠금 정본, CI 최소 권한 |
| **품질·검증** | `testing` | 검증 계약·시나리오·격리·유닛/통합/브라우저/타입/속성 기반(PBT) 테스트 |
| **품질·검증** | `code-review` | 독립 diff·PR 리뷰(결함·회귀·계약·보안·테스트 공백, P0–P3 심각도별 근거 보고) |
| **품질·검증** | `debugging` | 재현 우선·최소 반례·가설 검증·근본 원인 수정·회귀 테스트 승격 |
| **문서·표현** | `docs-authoring` | 기술 문서·README·API 계약·사용 안내·설계 제안·결정 기록(ADR) |
| **문서·표현** | `korean-editing` | 한국어 문구·초안·주석·템플릿 표현 간결화 |
| **Git·협업** | `git-commit` | Conventional Commits·커밋 단위·스테이징·`rebase` 정리·푸시 |
| **Git·협업** | `pr-authoring` | GitHub PR·GitLab MR 공통 표준 템플릿·제목/본문 작성·갱신·`gh`/`glab` 절차 |
| **에이전트 메타** | `agents-authoring` | `AGENTS.md` 작성·정제(기본값 생략 + 비기본 정책 근거·정본 링크 원칙 포함) |
| **에이전트 메타** | `skill-authoring` | `SKILL.md` 선택 조건·경계·본문·참고 문서 작성·정제 |
| **에이전트 메타** | `skill-eval` | 동일 과제·조건 실행 비교를 통한 지침 개선·효과 평가 |

## 스크립트 실행 환경

스킬 내부 스크립트(`skills/*/scripts/*.mts`)는 외부 의존성 없이 Node.js 내장 모듈과 타입 제거(type stripping) 문법만 사용합니다. Node.js 22.18+ / 24+에서 빌드 없이 바로 실행되며, `.mts` 확장자로 ESM·CommonJS·비-Node 저장소 어디서나 동일하게 동작합니다.

## 검증

```sh
pnpm install --frozen-lockfile
pnpm check
npx -y skills add . --list
```
