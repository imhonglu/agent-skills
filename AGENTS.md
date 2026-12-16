# 에이전트 작업 지침

`imhonglu/agent-skills` 저장소 전체에 적용하는 변경·검증 규칙입니다. 명령은 저장소 루트에서 실행합니다.
최초 설치는 [README.md](README.md#검증)를 따릅니다.

## 작업 원칙

- 기본값과 최신 안정 버전을 우선하고, 비기본 선택·우회·버전 고정에는 목적·유지 이유·공식 참고 링크를 남깁니다.
- 파일 변경은 `main`에 직접 반영하지 않고 작업 브랜치와 풀 리퀘스트(PR)로 마무리합니다. 풀 리퀘스트 본문은 [템플릿](.github/pull_request_template.md)을 채웁니다.
- 도구 버전은 [mise.toml](mise.toml), 의존성은 [package.json](package.json), 잠금은 `mise.lock`·`pnpm-lock.yaml`에서 관리하며 잠금 파일과 생성물은 직접 편집하지 않습니다.

## 명령

| 명령              | 용도                             |
| ----------------- | -------------------------------- |
| `mise run setup`  | 잠금 파일 기준 의존성 설치       |
| `mise run update` | 개발 도구·의존성 최신 갱신       |
| `pnpm fix`        | 린트 자동 수정·포맷              |
| `pnpm check`      | 전체 검사                        |
| `pnpm knip`       | 미사용 파일·의존성·내보내기 검사 |
| `pnpm test`       | 내부 검증 유닛 테스트            |
| `pnpm test:e2e`   | 배포 CLI·스킬 탐색 E2E 테스트    |
| `pnpm validate`   | 스킬 메타데이터·링크 단독 검증   |

`pnpm check`는 포맷 검사 → Oxlint의 린트·컴파일러 진단(`--type-check`) → 철자 검사 → 미사용 항목 검사 → 유닛 테스트 → E2E 테스트 순서로 실행합니다.
타입 검사는 `oxlint --type-check`에 단일 위임하며 별도 `typecheck` 스크립트는 두지 않습니다. `--type-check`는 `check`에서만 실행하고 `fix`·Git 훅·전역 `typeCheck` 옵션에는 추가하지 않습니다.

## 저장소 구조와 네이밍 표준

| 경로        | 역할                                                          |
| ----------- | ------------------------------------------------------------- |
| `skills/*`  | `npx skills add`로 배포되는 순수 스킬 정본 (테스트 파일 금지) |
| `scripts/*` | 저장소 내부 검증·도구 및 인접 유닛 테스트 (`*.test.ts`)       |
| `e2e/*`     | 배포 CLI·`skills` CLI 탐색 종단 간 테스트 (`*.e2e.ts`)        |

공개 스킬의 정본은 `skills/<kebab-case>/SKILL.md`입니다. 공개 배포 전용이므로 `metadata.internal: true`를 사용하지 않습니다.

| `metadata.tier` | 적용 기준                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| `core`          | 언어와 무관한 공통 작업                                                                                       |
| `stack`         | 특정 언어·기술에 종속된 작업. 마지막으로 검증한 연월을 `metadata.verified`에 `"YYYY-MM"` 형식의 문자열로 기록 |
| `optional`      | 프로젝트나 독자에 따라 선택하는 작업                                                                          |
| `meta`          | 스킬 자체의 작성·감사·정제                                                                                    |

- 모든 스킬에 `metadata.tier`를 지정하고 분류가 바뀌면 [README의 설치 안내](README.md#설치)와 분류 표를 함께 갱신합니다.
- 분기별 상세 설명·예제는 `references/` 바로 아래에 둡니다. 100줄을 초과하는 참고 문서에는 상단에 `## 목차`를 둡니다.
- 그대로 복사해 사용할 완성 템플릿과 원본 자산은 `assets/`, 결정적 검증·변환 스크립트는 `scripts/`에 둡니다.
- `references/`와 `assets/`의 모든 파일을 해당 `SKILL.md`에서 상대 링크나 백틱 경로로 직접 참조합니다. 형제 스킬로 상대 링크를 걸지 않습니다.

에이전트 지침의 실행 비교 평가는 [imhonglu/agent-harness](https://github.com/imhonglu/agent-harness)에서 담당합니다.

스킬 이름은 아래 3가지 규칙 중 하나를 따릅니다.

| 구분                  | 규칙                                  | 예                                                                                        |
| --------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| 언어·기술 자체        | 소문자 고유 명사 1단어                | `typescript`                                                                              |
| 보편 엔지니어링 활동  | 간결한 활동·영역명(1~2단어)           | `code-architecture`, `testing`, `code-review`, `debugging`, `git-commit`                  |
| 특정 산출물 작성·편집 | `<대상>-authoring` / `<대상>-editing` | `docs-authoring`, `pr-authoring`, `agents-authoring`, `skill-authoring`, `korean-editing` |

## 스킬 스크립트 규칙 (TypeScript)

- 배포용 스킬 스크립트(`skills/*/scripts/*.ts`)는 최신 Node.js([mise.toml](mise.toml) 기준)의 내장 타입 제거(type stripping)로 빌드 없이 실행합니다.
- Node.js 내장 모듈(`node:*`)만 import하고 외부 npm 의존성·`enum`·`namespace`·경로 별칭을 금지합니다. ESM·`type` 미지정·비-Node 저장소를 지원하며 레거시 `"type": "commonjs"` 명시 저장소는 지원 대상이 아닙니다.
- `skills/`는 소비자 저장소로 그대로 복사되는 배포 영역이므로 `*.test.ts`·`*.e2e.ts`를 두지 않고, CLI 동작은 루트 `e2e/*.e2e.ts`로 검증합니다.

## 검증

| 훅                              | 동작                                            | 설정                                           |
| ------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| [pre-commit](.husky/pre-commit) | 스테이징된 파일의 린트 자동 수정·포맷·철자 검사 | [lint-staged.config.ts](lint-staged.config.ts) |
| [commit-msg](.husky/commit-msg) | 커밋 메시지 형식 검사                           | [commitlint.config.ts](commitlint.config.ts)   |

변경 후 `pnpm fix`와 `pnpm check`가 모두 통과해야 합니다.
