# 설정 파일 작성 예제

포맷별 기본값 생략과 **목적 → 유지 이유 → 공식 참고 링크** 주석 규약 예제입니다.

## JSONC (린터·포매터·TypeScript)

```jsonc
// 기본 오류 검사에 Vitest 규칙을 추가하고 경고도 검사 실패로 처리합니다.
//
// 참고: https://oxc.rs/docs/guide/usage/linter/config
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",

  // plugins는 기본 플러그인 목록을 대체하므로 기본 플러그인도 함께 지정합니다.
  //
  // 참고: https://oxc.rs/docs/guide/usage/linter/plugins
  "plugins": ["unicorn", "typescript", "oxc", "vitest"],
  "options": {
    "denyWarnings": true,
  },
}
```

## TOML (`mise.toml`)

```toml
# 로컬과 CI에서 사용할 개발 도구 버전과 갱신 명령을 관리합니다.
# 같은 버전을 packageManager나 문서에 중복 선언하지 않습니다.
# 기존 mise.lock은 자동으로 사용·갱신하므로 lockfile 설정은 생략합니다.
#
# 참고: https://mise.jdx.dev/configuration.html

[tools]
node = "26.13.1"
pnpm = "12.23.0"
```

## YAML (GitHub Actions CI)

```yaml
# main 브랜치 푸시와 풀 리퀘스트에서 공통 검사를 실행합니다.
#
# 참고: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
name: ci

on:
  push:
    branches: [main]
  pull_request:

# 저장소 기본 권한과 관계없이 소스 읽기 권한만 요청합니다.
permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest

    # CI에서는 전체 검사를 실행하므로 로컬 Git 훅 설치를 생략합니다.
    # 참고: https://typicode.github.io/husky/how-to.html#ci-server-and-docker
    env:
      HUSKY: "0"
    steps:
      - uses: actions/checkout@v4
      - run: pnpm check
```

## 주석 미지원 JSON (`package.json` 등)

순수 JSON 파일에는 주석을 넣을 수 없으므로, 비기본 설정의 이유만 해당 디렉터리의 `README.md`에 짧게 기록합니다.

```markdown
- `type: "module"`: ESM 기본 실행과 Node.js 타입 제거 실행을 위해 사용합니다.
- `exports`: 내부 도우미 노출을 막고 `src/index.ts` 단일 공개 경로만 허용합니다.
```

## `.gitignore`

```gitignore
# 로컬 환경 파일은 제외하고 공유할 설정 예시는 추적합니다.
#
# 참고: https://git-scm.com/docs/gitignore
.env
.env.*
!.env.example
```
