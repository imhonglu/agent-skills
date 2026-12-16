# 에이전트 작업 지침

명령은 저장소 루트에서 실행합니다. 최초 설치는 [README 검증](README.md#검증)을 따릅니다.

## 변경과 검증

- 현재 작업 브랜치에서 사용자 변경을 보존하고 요청 범위만 수정합니다.
- `main`에 직접 반영하지 않고 [템플릿](.github/pull_request_template.md)을 채워 PR을 엽니다.
- 비밀정보와 로컬 환경 파일을 커밋하지 않습니다. Git 훅과 서명을 우회하지 않습니다.
- 변경 후 `pnpm fix`와 `pnpm check`가 모두 통과해야 합니다. `pnpm fix`로 사용자 변경까지 수정될 수 있으면 이번 작업 파일만 정리합니다.
- 검증 결과는 이번 변경으로 인한 실패와 기존 실패를 구분하고, 각 실패 원인과 미실행 검사의 사유를 보고합니다.
- 기본값과 최신 안정 버전을 우선합니다. 비기본 선택·우회·버전 고정 시 목적·유지 이유·공식 참고 링크를 남깁니다.
- 도구·의존성 버전의 정본은 각각 [mise.toml](mise.toml)과 [package.json](package.json)이며 `mise run update`로 갱신합니다.
- `mise.lock`·`pnpm-lock.yaml`과 생성물은 직접 편집하지 않습니다.
- 타입 검사는 `check`의 `oxlint --type-check`에만 맡깁니다. 별도 `typecheck` 스크립트를 만들거나 `fix`·Git 훅·전역 `typeCheck` 옵션에 타입 검사를 추가하지 않습니다.

## 공개 스킬

- 정본은 `skills/<kebab-case>/SKILL.md`입니다. 형식·메타데이터와 상대 링크의 경로·존재 검사는 [검증기](scripts/validate-skills.ts)에 맡깁니다.
- 변경한 제목 앵커(`#...`)는 대상 문서의 제목과 직접 대조합니다.
- 언어·기술 이름은 소문자 고유 명사 한 단어, 보편적인 엔지니어링 활동은 활동·영역명 한두 단어로 짓습니다.
- 산출물 작성 스킬은 `<대상>-authoring`, 편집 스킬은 `<대상>-editing`으로 이름을 짓습니다.
- `stack` 스킬의 `metadata.verified`에는 실제로 마지막 검증을 마친 연월을 기록합니다.
- 분류가 바뀌면 README의 [스킬 분류](README.md#스킬-분류)와 [설치 안내](README.md#설치)를 함께 갱신합니다.
- 스킬을 추가·삭제·개명하면 [공개 스킬 목록](scripts/validate-skills.test.ts)의 `EXPECTED_SKILLS`를 갱신합니다.
- `references/`에서 100줄을 초과하는 문서는 상단에 `## 목차`를 둡니다.

## 배포 스크립트와 테스트

- `skills/*/scripts/*.ts`는 [실행 환경](README.md#스크립트-실행-환경)에 맞춰 `node:*`만 가져오며 외부 의존성을 금지합니다.
- `skills/`에는 테스트를 두지 않습니다. 유닛 테스트는 `scripts/*.test.ts`, 배포 CLI의 E2E 테스트는 `e2e/*.e2e.ts`에 둡니다.
