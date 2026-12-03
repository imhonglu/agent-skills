# agent-skills

여러 프로젝트에서 재사용하는 에이전트 스킬 모음입니다. [skills CLI](https://github.com/vercel-labs/skills)로 설치하고 `skills-lock.json`으로 버전을 관리합니다.

## 설치

전체 스킬을 프로젝트에 설치합니다(`.agents/skills/` 정본, `.claude/skills/` 심볼릭 링크, `skills-lock.json` 갱신).

```sh
npx skills add imhonglu/agent-skills -a universal -a claude-code
```

필요한 스킬만 골라 설치할 때는 `--skill`을 지정합니다.

```sh
npx skills add imhonglu/agent-skills --skill typescript --skill testing -a universal -a claude-code
```

설치된 스킬을 최신 커밋으로 갱신합니다.

```sh
npx -y skills update -p -y
```

## 포함 스킬

| 스킬                | 분류      | 역할                                                                |
| ------------------- | --------- | ------------------------------------------------------------------- |
| `agents-authoring`  | 지침·메타 | `AGENTS.md` 등 저장소·하위 경로 에이전트 지침 작성·정제             |
| `skill-authoring`   | 지침·메타 | `SKILL.md` 선택 조건·경계·본문·참고 문서 작성·정제                  |
| `skill-improvement` | 지침·메타 | 동일 과제·조건 실행 비교를 통한 지침 개선·검증                      |
| `simple-korean`     | 작성      | 간결하고 자연스러운 한국어 초안·표현 다듬기                         |
| `project-structure` | 설계·개발 | 업무 개념·규칙·상태의 소유권 기반 도메인 경계·의존 방향 설계        |
| `typescript`        | 설계·개발 | TypeScript API·타입·단일 진입 파일·도메인 `types/`·모듈·패키지 구성 |
| `testing`           | 설계·개발 | Vitest 유닛·통합·브라우저·타입·속성 기반(`fast-check`) 테스트 설계  |
| `documentation`     | 설계·개발 | 기술 문서·README·API 계약·설계 제안·결정 기록·PR 설명 작성·갱신     |
| `git-commit`        | 워크플로  | Conventional Commits 한글 개조식 커밋·PR `rebase` 정리·푸시         |

## 검증

스킬을 추가하거나 수정한 뒤 메타데이터·상대 링크·CLI 탐색을 확인합니다.

```sh
node scripts/validate-skills.mjs
npx -y skills add . --list
```
