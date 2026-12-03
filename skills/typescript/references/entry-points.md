# 패키지 진입점 설정

## 목차

- [단일 배럴](#단일-배럴)
- [분리가 필요한 배럴](#분리가-필요한-배럴)
- [환경별 구현 선택](#환경별-구현-선택)
- [부수 효과를 보존하는 경로](#부수-효과를-보존하는-경로)
- [실행 명령](#실행-명령)

아래 구성은 소비자의 런타임이나 번들러가 워크스페이스의 `.ts` 소스를 직접 처리할 때 사용합니다.
JSON 예제에서 패키지 이름과 모듈 경로를 바꾼 뒤 `package.json`에 병합합니다.
빌드한 파일을 배포할 때는 `exports`의 실행 경로를 JavaScript 산출물에, 타입 경로를 선언 산출물에 맞춥니다.

Node.js의 내장 타입 제거는 `node_modules` 아래의 TypeScript 파일에 적용되지 않습니다.
배포 패키지는 지원 로더 또는 JavaScript 산출물로 실행합니다. 설치한 소비자의 실행 명령으로 공개 경로를 해석해 API를 호출합니다. 워크스페이스 소스를 직접 실행한 결과로 대신하지 않습니다.

참고: [Node.js 의존성의 타입 제거 제한](https://nodejs.org/api/typescript.html#type-stripping-in-dependencies)

## 단일 배럴

공유 패키지 `@example/library`는 `src/index.ts`에서 공개할 모듈을 직접 재수출합니다.
아래 예제는 [사용자 검증](type-patterns.md#외부-입력)을 `users/parse-user.ts`에, [상태별 문구](type-patterns.md#상태별-데이터)를 `users/profile/get-user-label.ts`에 둡니다. 이 배치에서 `get-user-label.ts`는 `User` 타입을 `../types/user.ts`에서 가져옵니다.

```text
src/
├── index.ts
├── utils/
│   └── is-non-empty.ts
└── users/
    ├── profile/
    │   └── get-user-label.ts
    ├── types/
    │   └── user.ts
    ├── utils/
    │   └── normalize-name.ts
    └── parse-user.ts
```

```json
{
  "exports": "./src/index.ts"
}
```

```ts
// src/index.ts
export type * from "./users/types/user.ts";
export * from "./users/parse-user.ts";
export * from "./users/profile/get-user-label.ts";
```

`users/`와 그 아래의 `types/`, `utils/`, `profile/`에는 중간 배럴인 `index.ts`를 두지 않습니다.
타입만 선언한 `user.ts`는 `export type *`로 재수출합니다. `export *`로 재수출하는 런타임 모듈의 named export는 모두 공개 계약에 포함됩니다.
범용 함수 `utils/is-non-empty.ts`와 도메인 도우미 `users/utils/normalize-name.ts`는 패키지 내부에서만 사용합니다. 루트 배럴에서는 이 도우미와 `testing/`의 테스트 준비 코드, 실행 진입점을 제외합니다.
기존 소비자가 값과 타입을 계속 import할 수 있어야 합니다. 이름 충돌을 피하거나 호환성을 지키거나 비공개 선언을 제외해야 하면 공개할 이름만 나열합니다.
다른 코드가 import할 API 없이 CLI만 제공하면 배럴과 `exports`를 생략합니다.

`export *`는 default export를 포함하지 않습니다.

### 참고

- [재수출과 이름 충돌](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/export#re-exporting_aggregating)
- [타입 전용 재수출](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#support-for-export-type-)

## 분리가 필요한 배럴

다음 중 하나가 필요할 때만 별도 배럴을 둡니다.

- 공통 API에서 특정 실행 환경(Node.js, 브라우저, worker, edge 등)의 전용 의존성 격리
- 소비자용 테스트 도우미를 별도 공개 경로로 제공
- 기존 소비자가 사용하는 공개 하위 경로 유지

패키지 전체가 한 환경 전용이면 그 이유만으로 경로를 나누지 않습니다. 아래 예제는 공통 API를 유지하고 Node.js 전용 구현을 `/node`로 분리합니다.

```json
{
  "exports": {
    ".": "./src/index.ts",
    "./node": "./src/node.ts",
    "./testing": "./src/testing.ts"
  }
}
```

| import 경로                | 용도                    | 실행 환경            |
| -------------------------- | ----------------------- | -------------------- |
| `@example/library`         | 타입·스키마·계산        | 공통 JavaScript      |
| `@example/library/node`    | 파일·프로세스·서버 실행 | Node.js              |
| `@example/library/testing` | 소비자용 검증 도구      | 도구가 요구하는 환경 |

```ts
// src/node.ts
export * from "./files/combine-files.ts";
```

구현은 [파일 I/O 예제](async-patterns.md#파일-io)를 사용합니다.

제품 코드는 검증 도구에 의존하지 않고 기본 배럴도 검증 배럴을 재수출하지 않습니다.
공개 `testing` 배럴은 각 소유 영역의 외부 소비자용 API를 모읍니다.

| 소비 경계     | 성공 기준                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| 브라우저 실행 | 소비자의 브라우저 빌드 명령이 전이 의존성의 Node.js 내장 모듈·전용 로더를 요구하지 않고 산출물을 만듦 |
| 타입 참조     | 소비자의 타입 검사 명령이 공개 선언과 type-only 전이 참조를 소비 환경의 전역 타입만으로 해석          |
| 설치          | 하위 경로를 사용하지 않아도 필수 의존성은 설치되므로, 선택 설치가 필요하면 패키지를 분리              |

## 환경별 구현 선택

| 바꿀 대상                        | 설정                        |
| -------------------------------- | --------------------------- |
| 같은 공개 API의 환경별 구현      | conditional exports         |
| 패키지 내부 의존성의 환경별 구현 | `imports`의 `#` 이름과 조건 |

조건은 객체의 키 순서대로 선택되므로 구체적인 조건을 먼저, 범용 대체 구현인 `default`를 마지막에 둡니다.
사용자 정의 조건을 쓸 때는 소비자의 실행 명령, 번들러, 타입 검사기가 모두 그 조건을 지원하고 활성화했는지 확인합니다.
각 지원 환경에서 소비자의 명령을 실행해 의도한 구현이 선택되는지 확인합니다. 공개 이름과 입출력 타입은 환경 간에 일치해야 하며, 초기화 효과도 명시한 대로 나타나야 합니다. 타입 검사기가 선택한 선언과 런타임 구현의 계약도 대조합니다.

### 참고

- [하위 경로](https://nodejs.org/api/packages.html#subpath-exports)
- [조건부 진입점](https://nodejs.org/api/packages.html#conditional-exports)
- [내부 imports](https://nodejs.org/api/packages.html#subpath-imports)

## 부수 효과를 보존하는 경로

`sideEffects`는 import 시 필요한 부수 효과를 번들러에 알립니다. 내보낸 함수를 호출할 때만 발생하는 효과는 이 판정에서 제외합니다.

| import 시 필요한 부수 효과                   | 선언                       |
| -------------------------------------------- | -------------------------- |
| 없음                                         | `false`                    |
| 일부 파일에 있음 (CSS, 폴리필, 전역 등록 등) | 해당 파일 경로나 glob 배열 |
| 확인하지 못함                                | 생략                       |

`sideEffects` 배열에 없는 파일은 제거 가능한 것으로 취급됩니다. 초기화를 별도 경로로 제공하면 소비자가 그 경로를 import하도록 안내합니다.

```json
{
  "exports": {
    ".": "./src/index.ts",
    "./register": "./src/register.ts"
  },
  "sideEffects": ["**/*.css", "./src/register.ts"]
}
```

`import "@example/library/register"`로 초기화합니다.
루트 import로도 초기화하려면 `src/index.ts`에서 등록 파일을 import하고 루트 파일도 `sideEffects`에 포함합니다.
빌드한 파일을 배포할 때는 두 필드의 경로를 산출물에 맞춥니다. 소비 패키지의 프로덕션 빌드로 만든 번들에서 미사용 export가 제거되고 명시적으로 import한 등록 코드와 스타일이 남는지 확인합니다. 번들을 실행해 등록 결과와 스타일 적용도 확인합니다.
`sideEffects`는 Node.js의 모듈 로드나 import 순서를 제어하지 않습니다.

참고: [webpack의 부수 효과 경로 처리](https://webpack.js.org/guides/tree-shaking/#mark-the-file-as-side-effect-free)

## 실행 명령

CLI 패키지의 `package.json`에서 `bin`을 실행 명령의 단일 정본으로 삼습니다. 같은 진입점을 `scripts.start`에 중복 등록하지 않습니다. 아래는 Node.js가 TypeScript 소스를 직접 실행하는 워크스페이스 패키지의 예입니다.

```json
{
  "name": "@example/cli",
  "bin": {
    "example-cli": "./src/main.ts"
  }
}
```

`src/main.ts`의 첫 줄에 `#!/usr/bin/env node`를 쓰고 패키지 디렉터리에서 `chmod +x src/main.ts`로 실행 권한을 줍니다. 빌드해서 배포할 때는 `bin`이 같은 shebang과 실행 권한을 갖춘 JavaScript 산출물을 가리키게 합니다.

워크스페이스 루트의 `devDependencies`에 `"@example/cli": "workspace:*"`를 추가하고 의존성을 설치한 뒤 루트에서 실행합니다.

```sh
pnpm example-cli --help
```

이 명령은 호출자의 현재 작업 디렉터리(`cwd`)를 유지하므로 상대 경로로 넘긴 파일은 루트를 기준으로 찾습니다. `pnpm --filter`로 패키지 스크립트를 실행하면 `cwd`가 패키지 디렉터리로 바뀝니다. [pnpm의 의존 패키지 명령 실행](https://pnpm.io/cli/exec)

`src/main.ts`는 인수 전달, 표준 스트림 출력, `process.exitCode` 설정만 맡습니다. 공개 배럴(`src/index.ts`)에서는 이 파일을 제외합니다.
인수 파싱은 `parse-*-args.ts`의 순수 함수로 분리합니다. 첫 인수가 `--`이면 하나만 제거해 `pnpm example-cli -- --flag`를 `example-cli --flag`와 같게 해석합니다. 뒤에 나오는 구분자는 보존합니다.
명령 실행은 `run-*-cli.ts`에 두고 파일 접근이나 로그 출력에 필요한 함수를 주입합니다. 단위 테스트에서는 자식 프로세스를 띄우지 않고 파서와 실행 함수를 직접 호출합니다.

- `stdout`에는 `--json`의 결과 데이터나 보고서처럼 파이프로 전달할 최종 출력만 씁니다.
- `stderr`에는 실시간 진행 로그와 오류 메시지를 씁니다. `--quiet`로 진행 로그만 끌 수 있게 합니다.
- 종료 코드는 성공이면 `0`, 런타임 오류나 검증 실패면 `1`, CLI 인자나 사용법 오류면 `2`로 정합니다.

Knip 같은 미사용 코드 분석 도구가 `package.json`의 `bin`과 `exports`를 진입점으로 인식하는지 확인합니다. 동적으로 로드하는 모듈과 테스트용 자식 프로그램(`fixtures/<프로그램>/main.ts`)도 확인하고, 누락된 경로를 분석 도구의 진입점 설정에 추가합니다.
