# 에이전트 작업 지침

`imhonglu/agent-skills` 저장소의 스킬 작성·명명·스크립트·검증 규칙입니다.

## 기본 원칙

- 기본값과 최신 안정 버전을 우선하고, 비기본 선택·우회·버전 고정에는 목적·유지 이유·공식 참고 링크를 남깁니다.
- 도구 버전은 [mise.toml](mise.toml), 의존성은 [package.json](package.json), 잠금은 `mise.lock`·`pnpm-lock.yaml`에서 관리하며 잠금 파일은 직접 편집하지 않습니다.
- 파일 변경은 `main`에 직접 반영하지 않고 작업 브랜치와 풀 리퀘스트(PR)로 마무리합니다.

## 구조와 네이밍 표준

모든 공개 스킬 정본은 `skills/<kebab-case>/SKILL.md`에 두고, 상세 예제는 `references/`, 실행 보조 스크립트는 `scripts/`에 둡니다. 이 저장소는 공개 배포 전용이므로 `metadata.internal: true`를 사용하지 않습니다.

스킬 이름은 아래 3가지 규칙 중 하나를 따릅니다.

| 구분 | 규칙 | 예 |
| --- | --- | --- |
| 언어·기술 자체 | 소문자 고유 명사 1단어 | `typescript` |
| 보편 엔지니어링 활동 | 간결한 활동·영역명(1~2단어) | `code-architecture`, `testing`, `code-review`, `debugging`, `git-commit` |
| 특정 산출물 작성·편집·평가 | `<대상>-authoring` / `<대상>-editing` / `<대상>-eval` | `docs-authoring`, `pr-authoring`, `agents-authoring`, `skill-authoring`, `korean-editing`, `skill-eval` |

## 스킬 스크립트 규칙 (TypeScript)

- 배포용 스킬 스크립트(`skills/*/scripts/*.mts`)는 최신 Node.js([mise.toml](mise.toml) 기준)의 내장 타입 제거(type stripping)로 소비 저장소에서 빌드 없이 실행합니다.
- 소비 저장소의 `"type": "commonjs"` 설정과 충돌하지 않도록 반드시 `.mts` 확장자를 사용하고, Node.js 내장 모듈(`node:*`)만 import합니다(외부 npm 의존성·`enum`·`namespace`·경로 별칭 금지).
- 저장소 자체 검증 스크립트(`scripts/*.ts`)도 TypeScript(`erasableSyntaxOnly`)로 작성하고 `pnpm typecheck` 대상에 포함합니다.

## 검증

변경 후 아래 명령이 모두 통과해야 합니다.

```sh
pnpm check
npx -y skills add . --list
```
