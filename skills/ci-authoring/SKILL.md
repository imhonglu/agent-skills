---
name: ci-authoring
description: GitHub Actions(.github/workflows/ci.yml)와 GitLab CI(.gitlab-ci.yml)의 검증 파이프라인 도입 타당성을 판단하고 파이프라인을 설계·추가·정비합니다. mise 잠금, 최소 권한, 중복 실행 방지, mise.toml과 CI 러너 플랫폼 동기화에 사용합니다. 배포·릴리스 파이프라인 운영, 로컬 정기 스케줄, PR/MR 본문 작성(pr-authoring), 단순 테스트 실행만 요청하면 제외합니다.
metadata:
  tier: optional
---

# CI 검증 파이프라인 작성·정비

## 도입 기준과 중단점

- 공개 기여 검증·협업자 공통 검사·보호 브랜치 병합 조건·환경별 검증 중 하나가 필요할 때만 CI를 추가합니다.
- 개인 비공개 저장소에서 로컬 전체 검사·Git 훅·정기 검사와 겹치면 도입 전 필요성을 확인하고 중복 CI 제거 또는 도입 보류를 제안합니다.
- 시크릿 값·조직 전용 러너 태그·배포 권한은 추정하지 말고 확인 전까지 설정을 보류합니다.

## 템플릿과 필수 계약

[GitHub Actions 템플릿](assets/github-ci.yml)은 `.github/workflows/ci.yml`로, [GitLab CI 템플릿](assets/gitlab-ci.yml)은 `.gitlab-ci.yml`로 복사합니다.
대상 저장소의 `package.json`·`mise.toml`·기본 브랜치·검증 명령에 맞춰 조정하고 기존 CI가 있으면 필요한 부분만 병합합니다.

- GitHub은 `permissions: { contents: read }`로 권한을 제한하고 `concurrency`에서 PR만 `cancel-in-progress: true`로 설정해 기본 브랜치 실행을 취소하지 않습니다.
- 저장소 적용 시 `jdx/mise-action` 등 외부 액션은 전체 40자 커밋 SHA로 고정하고 `# vX.Y.Z` 주석을 병기합니다. 태그·브랜치만 쓰면 출처의 신뢰성과 실행 권한을 확인합니다.
- GitLab은 `workflow.rules`로 MR·기본 브랜치 push·수동 실행만 허용해 브랜치와 MR의 이중 실행을 막고 `interruptible: true`를 지정합니다.
- `HUSKY: "0"`으로 훅을 끕니다. 도구 설치 단계에 `MISE_LOCKED: "1"`을 설정해 러너 플랫폼의 잠금 정보가 없으면 설치를 중단합니다.
- `pnpm install --frozen-lockfile` 또는 같은 잠금 조건의 `mise run setup` 직후 `git diff --exit-code`를 실행합니다. 잠금 파일 등 추적 파일에 스테이징되지 않은 변경이 있으면 실패합니다.
- `mise.toml`이 있으면 CI 러너 플랫폼(예: `linux-x64`)을 `mise.toml`의 잠금 갱신 명령과 `AGENTS.md`에 함께 추가하고 기존 플랫폼을 포함해 `mise lock --platform ...`으로 `mise.lock`을 재생성합니다.

## 검증과 보고

워크플로 문법을 검사하고 설치·검증 명령이 대상 저장소에 있는지, 러너 플랫폼이 `mise.lock`과 일치하는지 확인합니다.
변경 파일, 트리거·권한·중복 방지 설정, `mise.lock` 갱신 여부와 원격 실행 결과를 보고합니다. 원격 실행을 확인하지 못했다면 미검증으로 표시합니다.
