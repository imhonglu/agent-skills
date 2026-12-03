# 에이전트 작업 지침

`imhonglu/agent-skills` 저장소의 스킬 작성·검증 규칙입니다.

## 구조

- 모든 공개 스킬 정본은 `skills/<kebab-case>/SKILL.md`에 둡니다.
- 조건별 예제·도구별 상세는 해당 스킬의 `references/`에, 실행 보조 스크립트는 `scripts/`에 둡니다.
- 이 저장소는 공개 배포 전용이므로 `metadata.internal: true`를 사용하지 않습니다.
- 특정 저장소 전용 규칙이나 CLI 결합 지침은 해당 소비 저장소의 로컬 스킬·`AGENTS.md`에 둡니다.

## 작성·검증 원칙

- 스킬 작성·정제는 `skills/skill-authoring/SKILL.md`, 한국어 표현 정제는 `skills/simple-korean/SKILL.md` 기준을 따릅니다.
- 파일 변경은 `main`에 직접 반영하지 않고 작업 브랜치와 풀 리퀘스트(PR)로 마무리합니다.
- 변경 후 아래 명령으로 frontmatter·상대 링크·`skills` CLI 탐색을 모두 확인합니다.

```sh
node scripts/validate-skills.mjs
npx -y skills add . --list
```
