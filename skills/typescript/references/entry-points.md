# 패키지 진입점과 실행 환경

## 공개 파일과 배럴

`package.json`의 `exports`를 공개 import 경로의 단일 정본으로, `bin`을 설치할 명령의 단일 정본으로 삼습니다.
파일을 공개 단위로 삼고 각 배럴에서 직접 재수출합니다. 내부용 export는 별도 파일로 분리합니다. 다음은 ESM 배포 예입니다.

```ts
export * from "./orders/confirm-order.js";
export type * from "./orders/types/order.js";
```

- 공개 모듈은 `export *`로 재수출합니다. 새로 추가한 named export도 공개 계약에 포함되며 default export는 제외됩니다.
- 타입 전용 모듈은 `export type *`로 재수출합니다. 실행 시 해당 모듈을 불러오지 않습니다.
- 파일 경계 문제를 선택적 재수출로 가리지 않습니다. `export { X } from …`과 `export type { X } from …`은 이름 충돌 해소·별칭 지정·기존 계약 유지를 위해 불가피할 때만 씁니다.

[재수출과 이름 충돌](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/export#re-exporting_aggregating) · [타입 전용 재수출](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#support-for-export-type-)

## 환경·기능별 서브패스

값 하나만 재수출해도 원본 모듈의 초기화 코드는 실행됩니다. 환경별 구현은 별도 파일로 분리해 해당 [공개 서브패스](https://nodejs.org/api/packages.html#subpath-exports)(`/node`·`/browser`·`/testing`) 진입점에서만 `export *`로 재수출합니다.
아래 구성은 각 공개 경로의 `.js`와 같은 이름의 `.d.ts`를 함께 배포합니다. 선언 위치가 다르면 루트처럼 `types`를 명시합니다.

```json
{
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    },
    "./node": "./dist/node.js",
    "./browser": "./dist/browser.js",
    "./testing": "./dist/testing.js"
  },
  "bin": {
    "order-cli": "./dist/main.js"
  }
}
```

- `/node`에는 파일 시스템 등 서버 의존성을 격리합니다. `/browser`는 전이 의존성과 타입 선언까지 Node.js 전용 모듈 없이 해석돼야 합니다.
- `/testing`은 외부 테스트 소비자가 쓸 때만 공개합니다. 테스트 도구 없이 루트를 로드할 수 있어야 합니다.
- 대형 패키지에서 일부 기능만 써도 전체 모듈을 평가한다면 `/orders`, `/payments`처럼 기능별 서브패스를 제공합니다. 각 경로가 루트를 다시 거치면 분리 효과가 사라집니다.
- 서브패스는 로드 범위를 나눕니다. 설치되는 필수 의존성까지 나눠야 한다면 패키지 분리를 검토합니다.

공개 계약이 같고 구현만 다르면 [조건부 진입점](https://nodejs.org/api/packages.html#conditional-exports)을 씁니다.
조건은 키 순서대로 검사합니다. 같은 조건 객체에서 `types`를 먼저, 구체적인 실행 조건을 이어 적고 `default`를 마지막에 둡니다.
ESM과 CommonJS를 함께 배포하면 각 분기에 모듈 형식이 일치하는 선언을 연결합니다.
패키지 내부 구현만 선택할 때는 [`imports`의 `#` 경로](https://nodejs.org/api/packages.html#subpath-imports)를 사용합니다.

## 배럴의 부수 효과

배럴이 재수출한 모듈 하나가 로드 시 전역 등록을 수행하면 무관한 심볼만 가져와도 등록 코드가 실행될 수 있습니다.
번들러도 해당 경로를 제거하기 어려워집니다. 초기화가 선택 사항이면 별도 `./register` 경로에서만 실행합니다.

- 배포 파일 전체에서 import 시 필요한 부수 효과가 없음을 확인한 뒤에만 `"sideEffects": false`를 선언합니다.
- CSS·폴리필·등록 코드가 필요하면 `"sideEffects": ["**/*.css", "./dist/register.js"]`처럼 보존할 산출물을 열거합니다. 누락된 파일은 제거될 수 있으므로 범위가 불확실하면 필드를 생략합니다.
- [`sideEffects`](https://webpack.js.org/guides/tree-shaking/#mark-the-file-as-side-effect-free)는 번들러가 사용합니다. Node.js의 모듈 평가 순서는 바뀌지 않습니다.

## 실행 명령

- CLI 패키지는 `package.json`의 [`bin`](https://docs.npmjs.com/cli/configuring-npm/package-json#bin)을 단일 정본으로 두고 `scripts.start`에 중복 등록하지 않습니다. CLI만 제공하면 공개 배럴과 `exports`를 생략합니다.
- 실행 파일(`src/main.ts` 또는 빌드 산출물) 첫 줄에 `#!/usr/bin/env node`를 두고 `chmod +x`로 실행 권한을 줍니다. 워크스페이스 루트 `devDependencies`에 `"workspace:*"`로 연결해 `pnpm <명령>`으로 실행하면 호출자의 `cwd`가 보존됩니다(`pnpm --filter`는 `cwd`를 패키지 디렉터리로 바꿈).
- `src/main.ts`는 인수 전달·스트림 출력·`process.exitCode`만 맡고 공개 배럴에서 제외합니다. 인수 파싱은 `parse-*-args.ts` 순수 함수로 분리해 선행 `--` 하나만 제거하고 뒤쪽 `--`는 보존합니다. 실행 로직은 `run-*-cli.ts`에 두고 의존성을 주입해 테스트합니다.
- `stdout`은 `--json` 등 파이프 가능한 최종 결과만, `stderr`는 진행·오류 로그만 씁니다(`--quiet`는 진행 로그만 억제). 종료 코드는 **성공 `0`, 런타임 오류·검증 실패 `1`, CLI 인수·사용법 오류 `2`**로 구분합니다. 라이브러리를 import하는 것만으로 명령이 실행되거나 종료 코드가 바뀌면 안 됩니다.

## 타입 검사와 직접 실행

- [TypeScript 6.0](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html)부터 기본값은 `strict: true`와 `types: []`입니다. 상속 설정을 먼저 확인합니다. Node.js 전역이 필요한 프로젝트에 `@types/node`를 설치하고 `"types": ["node"]`를 명시합니다.
- TypeScript 6.0에서 폐기 예정이던 `baseUrl`은 TS 7.0(`tsgo`)에서 제거됐습니다. `"paths": { "@app/*": ["./src/*"] }`처럼 설정 파일 기준 상대 경로를 직접 적습니다. [`paths`](https://www.typescriptlang.org/tsconfig/paths.html)는 출력 코드의 import를 바꾸지 않습니다.
- [Node.js 내장 타입 제거](https://nodejs.org/api/typescript.html)는 24.12부터 안정화됐고 26에서 `--experimental-transform-types`가 제거됐습니다. Node.js는 `tsconfig.json`을 읽지 않으므로 상대 import에 실제 `.ts` 확장자를 붙이고 `paths` 별칭에 의존하지 않습니다.
- 직접 실행할 소스는 [`--erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html)를 켜서 변환이 필요한 문법을 차단합니다. `verbatimModuleSyntax`로 타입 전용 import를 구분하고 검사용 `noEmit` 구성에서 `allowImportingTsExtensions`를 켭니다.
- Node.js는 `node_modules` 아래의 `.ts`에서 타입을 제거하지 않습니다. 설치할 패키지의 `exports`와 `bin`은 실제 JavaScript 산출물을 가리키게 합니다. `noEmit` 검사는 배포 파일을 만들지 않습니다.

## 진단과 배포 검증

<!-- cspell:words tsrs -->

1. [Oxlint](https://oxc.rs/docs/guide/usage/linter/cli.html)로 타입 진단을 통합하면 전체 검사에서 `oxlint --type-check`로 한 번만 실행합니다. 설치 버전의 `tsgolint`/`tsrs` 지원을 확인합니다. 별도 `tsc --noEmit`, 자동 수정, 훅에 같은 진단을 추가하지 않습니다.
2. 누락이 의심되면 컴파일러의 `--showConfig`와 `--listFilesOnly`로 상속 결과와 참조 파일을, `oxlint --debug files`로 린터의 탐색 범위를 대조합니다.
3. 배포용 압축 파일을 [publint](https://publint.dev/)와 [`@arethetypeswrong/cli`](https://github.com/arethetypeswrong/arethetypeswrong.github.io/tree/main/packages/cli)로 검사합니다. 각 공개 경로의 실행 파일과 선언이 지원하는 모듈 형식으로 해석되는지 확인합니다.
4. 깨끗한 소비자 환경에 그 파일을 설치해 공개 경로를 import하고 CLI를 실행합니다. 비공개 경로는 차단되고 브라우저 프로덕션 번들에는 필요한 초기화와 스타일만 남는지 확인합니다.
