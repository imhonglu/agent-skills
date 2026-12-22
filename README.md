# agent-skills

여러 프로젝트에서 함께 쓰는 에이전트 스킬을 모았습니다. [skills CLI](https://github.com/vercel-labs/skills)로 스킬을 설치하고 `skills-lock.json`으로 버전을 관리합니다.

## 스킬 분류

각 스킬의 `metadata.tier`는 아래 표의 분류를 나타냅니다. 설치할 때는 CLI에 스킬 이름을 지정합니다.

| tier       | 선택 기준                                          | 스킬                                                                                                                           |
| ---------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `core`     | 언어와 관계없이 설계, 검증, 문서 작성, 협업에 사용 | `code-architecture`, `testing`, `code-review`, `debugging`, `docs-authoring`, `agents-authoring`, `git-commit`, `pr-authoring` |
| `stack`    | 프로젝트에서 쓰는 언어와 기술에 맞춰 선택          | `typescript`, `hono`, `zod`, `react`, `tailwindcss`                                                                            |
| `optional` | 프로젝트나 독자에 맞춰 선택                        | `korean-editing`, `ci-authoring`                                                                                               |
| `meta`     | 스킬 설계, 감사, 개선에 사용                       | `skill-authoring`                                                                                                              |

## 설치

스킬을 설치할 프로젝트의 루트에서 필요한 명령을 실행합니다. 아래 설치 명령은 `.agents/skills/`에 스킬 원본을 저장하고 `.claude/skills/`에 심볼릭 링크를 만듭니다. 설치 내역은 `skills-lock.json`에 반영됩니다.

### 코어 설치

공통 작업에 쓰는 `core` 스킬 8종을 설치합니다.

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code \
  --skill code-architecture testing code-review debugging \
  docs-authoring agents-authoring git-commit pr-authoring
```

### 스택 및 선택 스킬 추가

`--skill` 뒤에 필요한 스킬 이름만 나열합니다. 프로젝트에서 쓰지 않는 `stack` 스킬을 빼면 에이전트가 항상 읽어 들이는 메타데이터(L1)의 양을 줄일 수 있습니다.

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code \
  --skill typescript hono zod react tailwindcss
```

작업에 따라 다음 옵션을 추가합니다.

- 한국어 문구와 용어 교정에 `--skill korean-editing`을 사용합니다.
- CI 파이프라인 작성과 정비에 `--skill ci-authoring`을 사용합니다.
- 스킬 작성과 감사에 `--skill skill-authoring`을 사용합니다.

### 전체 설치

모든 스킬을 한 번에 설치하려면 `--skill '*'`을 사용합니다. 별표를 따옴표로 감싸면 셸이 별표를 파일명으로 확장하지 않습니다.

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code --skill '*'
```

### 갱신

프로젝트에 설치한 스킬을 최신 커밋으로 갱신합니다.

```sh
npx -y skills update -p -y
```

## 스크립트 실행 환경

스킬 스크립트(`skills/*/scripts/*.ts`)는 외부 의존성 없이 Node.js 내장 모듈만 사용합니다. Node.js의 타입 제거(type stripping) 기능으로 처리할 수 있는 문법만 쓰므로 [mise.toml](mise.toml)에 지정한 최신 Node.js에서 별도 빌드 없이 실행할 수 있습니다.

ESM을 사용하는 저장소, `type`을 지정하지 않은 저장소, Node.js를 쓰지 않는 저장소에서 실행할 수 있습니다. `"type": "commonjs"`를 명시한 저장소는 지원하지 않습니다.

## 검증

[mise](https://mise.jdx.dev/getting-started.html)로 도구를 설치한 뒤 실행합니다.

```sh
mise trust
mise install --locked
mise run setup
pnpm check
```
