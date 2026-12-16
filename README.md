# agent-skills

여러 프로젝트에서 재사용하는 에이전트 스킬 모음입니다. [skills CLI](https://github.com/vercel-labs/skills)로 설치하고 `skills-lock.json`으로 버전을 관리합니다.

## 스킬 분류

스킬의 `metadata.tier`는 설치할 스킬을 고르는 기준입니다. CLI에는 스킬 이름을 지정합니다.

| tier       | 선택 기준                                     | 스킬                                                                                                                           |
| ---------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `core`     | 언어와 관계없이 쓰는 설계·검증·문서·협업 절차 | `code-architecture`, `testing`, `code-review`, `debugging`, `docs-authoring`, `agents-authoring`, `git-commit`, `pr-authoring` |
| `stack`    | 프로젝트의 언어·기술에 맞춰 추가              | `typescript`, `hono`, `zod`, `react`, `tailwindcss`                                                                            |
| `optional` | 프로젝트나 독자에 맞춰 추가                   | `korean-editing`, `ci-authoring`                                                                                               |
| `meta`     | 스킬 자체를 설계·감사·정제할 때 추가          | `skill-authoring`                                                                                                              |

에이전트 지침의 실행 비교 평가는 [imhonglu/agent-harness](https://github.com/imhonglu/agent-harness)에서 담당합니다.

## 설치

대상 프로젝트 루트에서 프로필에 맞는 명령을 실행합니다. 아래 예시는 `.agents/skills/`에 정본을 두고 `.claude/skills/`에 심볼릭 링크를 만들며 `skills-lock.json`을 갱신합니다. 사용하지 않는 `stack` 스킬은 생략해 상시 메타데이터(L1) 부담을 줄입니다.

### 코어 설치

공통 작업에 쓰는 `core` 스킬 8종을 설치합니다.

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code \
  --skill code-architecture testing code-review debugging \
  docs-authoring agents-authoring git-commit pr-authoring
```

### 스택·선택 스킬 추가

`--skill` 뒤에 프로젝트 스택과 필요한 선택 스킬만 적습니다.

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code \
  --skill typescript hono zod react tailwindcss
```

한국어 문구·용어 교정에는 `--skill korean-editing`, CI 파이프라인 작성·정비에는 `--skill ci-authoring`, 스킬 작성·감사에는 `--skill skill-authoring`을 추가합니다.

### 전체 설치

모든 분류의 스킬을 한 번에 설치하려면 셸이 별표를 파일명으로 확장하지 않도록 따옴표로 감쌉니다.

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code --skill '*'
```

### 갱신

프로젝트에 설치한 스킬을 최신 커밋으로 갱신합니다.

```sh
npx -y skills update -p -y
```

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
