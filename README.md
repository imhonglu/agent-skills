# agent-skills

여러 프로젝트에서 재사용하는 에이전트 스킬 모음입니다. [skills CLI](https://github.com/vercel-labs/skills)로 설치하고 `skills-lock.json`으로 버전을 관리합니다.

## 설치

전체 12개 스킬을 프로젝트에 설치합니다(`.agents/skills/` 정본, `.claude/skills/` 심볼릭 링크, `skills-lock.json` 갱신).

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

## 포함 스킬 (관심사별 12개)

| 관심사 축         | 스킬                | 핵심 소유 경계                                                                                                        |
| ----------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **구조·배치**     | `code-architecture` | 도메인 경계·의존 방향 + 언어 무관 모듈·디렉터리 배치(단일 진입, `<domain>/types/`·`testing/`, 루트 `e2e/`, 단일 배럴) |
| **언어 구현**     | `typescript`        | TypeScript 타입·비동기·오류·TSDoc·`exports`/`tsconfig`/빌드 구성                                                      |
| **품질·검증**     | `testing`           | 검증 계약·시나리오·격리·`*.test.ts`·`e2e/*.e2e.ts`·`AsyncDisposable`/`test.extend` fixture·PBT                        |
| **품질·검증**     | `code-review`       | 독립 diff·PR 리뷰(결함·회귀·계약·보안·테스트 공백, P0–P3 심각도별 근거 보고)                                          |
| **품질·검증**     | `debugging`         | 재현 우선·최소 반례·가설 검증·근본 원인 수정·회귀 테스트 승격                                                         |
| **문서·표현**     | `docs-authoring`    | 기술 문서·README·API 계약·사용 안내·설계 제안·결정 기록(ADR)                                                          |
| **문서·표현**     | `korean-editing`    | 한국어 문구·초안·주석·템플릿 표현 간결화                                                                              |
| **Git·협업**      | `git-commit`        | Conventional Commits·커밋 단위·스테이징·`rebase` 정리·푸시                                                            |
| **Git·협업**      | `pr-authoring`      | GitHub PR·GitLab MR 공통 표준 템플릿·제목/본문 작성·갱신·`gh`/`glab` 절차                                             |
| **에이전트 메타** | `agents-authoring`  | `AGENTS.md` 작성·정제(기본값·최신 안정 버전 우선·근거 링크·잠금 정본 원칙 포함)                                       |
| **에이전트 메타** | `skill-authoring`   | `SKILL.md` 선택 조건·경계·본문·참고 문서 작성·정제                                                                    |
| **에이전트 메타** | `skill-eval`        | 동일 과제·조건 실행 비교를 통한 지침 개선·효과 평가                                                                   |

## 스크립트 실행 환경

스킬 내부 스크립트(`skills/*/scripts/*.ts`)는 외부 의존성 없이 Node.js 내장 모듈과 타입 제거(type stripping) 문법만 사용합니다. 최신 Node.js([mise.toml](mise.toml) 기준)에서 빌드 없이 바로 실행되며, ESM·`type` 미지정·비-Node 저장소를 지원합니다(레거시 `"type": "commonjs"` 명시 저장소는 미지원).

## 검증

[mise](https://mise.jdx.dev/getting-started.html)로 도구를 설치한 뒤 실행합니다.

```sh
mise trust
mise install --locked
mise run setup
pnpm check
```
