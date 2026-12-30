# 패키지 진입점과 실행 환경

## 배럴과 서브패스

- 공개 import 경로의 정본은 `package.json`의 `exports`입니다.

- [`export *`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/export#re-exporting_aggregating)는 새 named export도 공개하고 default는 제외합니다. 타입 전용 모듈은 [`export type *`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#support-for-export-type-)로 재수출해 런타임에 로드하지 않습니다.
- 값 하나만 재수출해도 원본이 초기화되므로 환경별 파일은 해당 [서브패스](https://nodejs.org/api/packages.html#subpath-exports)에서만 재수출합니다.
- 서버 의존성은 `/node`에 격리합니다. 브라우저 진입점은 전이 의존성·`.d.ts`까지 Node.js 전용 모듈·타입 없이 해석돼야 합니다.
- `/testing`은 외부 테스트 소비자가 쓸 때만 공개합니다. 프로덕션 루트는 테스트 도구 없이 로드돼야 합니다.
- 전체 로드를 피하려면 루트를 우회하는 기능별 서브패스를 제공합니다. 필수 설치 의존성까지 나누려면 패키지 분리를 검토합니다.
- 공개 경로마다 `.js`와 같은 이름의 `.d.ts`를 함께 배포하고 선언 위치가 다르면 `types`를 명시합니다.
- 계약이 같고 구현만 다르면 [조건부 진입점](https://nodejs.org/api/packages.html#conditional-exports)을 씁니다. 같은 객체에서는 `types` → 구체적 실행 조건 → `default` 순으로 키를 둡니다.
- ESM과 CommonJS(CJS)를 함께 배포하면 분기별 실행 파일과 선언의 모듈 형식을 맞춥니다. 내부 구현 선택에는 [`imports`의 `#` 경로](https://nodejs.org/api/packages.html#subpath-imports)를 씁니다.

## 부수 효과

- 배럴에서 전역 등록을 분리해 선택적 초기화는 `./register`에서만 실행합니다.
- 모든 배포 파일에 import 시 필요한 부수 효과가 없을 때만 `"sideEffects": false`를 선언합니다. CSS·폴리필·등록 등 보존할 산출물은 빠짐없이 열거하고 범위가 불확실하면 필드를 생략합니다.
- [`sideEffects`](https://webpack.js.org/guides/tree-shaking/#mark-the-file-as-side-effect-free)는 번들러용이며 Node.js의 모듈 평가 순서를 바꾸지 않습니다.

## 실행 명령

- 설치 명령은 [`package.json#bin`](https://docs.npmjs.com/cli/configuring-npm/package-json#bin)에만 등록합니다. `scripts.start`에 중복 등록하지 않습니다. CLI 전용이면 배럴과 `exports`를 생략합니다.
- 실행 파일(`src/main.ts` 또는 빌드 산출물) 첫 줄에 `#!/usr/bin/env node`를 두고 `chmod +x`로 실행 권한을 줍니다.
- 워크스페이스 루트 `devDependencies`에 `"workspace:*"`로 연결해 `pnpm <명령>`으로 호출자의 `cwd`를 보존합니다. `pnpm --filter`는 `cwd`를 패키지 디렉터리로 바꿉니다.
- `src/main.ts`는 인수 전달·스트림 출력·`process.exitCode`만 맡습니다. 라이브러리 import 시 명령 실행·종료 코드 변경을 금합니다.
- `pnpm run` 등 래퍼가 전달하는 선행 `--`를 허용하는 서브커맨드·래퍼 CLI는 `parse-*-args.ts` 순수 파서에서 첫 인수가 `--`이면 하나만 제거하고 뒤쪽 `--`는 옵션 종료용으로 보존합니다. 첫 위치 인수가 `-`로 시작할 수 있는 직접 실행 CLI는 맨 앞 `--`도 옵션 종료용으로 유지합니다. `run-*-cli.ts`는 의존성을 주입해 테스트합니다.
- `env`·`cwd`로 정한 절대 경로는 비동기 작업과 오류 보고에 그대로 씁니다.
- `stdout`에는 `--json` 등 파이프 가능한 최종 결과만, `stderr`에는 진행·오류 로그만 씁니다. `--quiet`는 진행 로그만 억제합니다.
- 종료 코드는 성공 `0`, 런타임 오류·검증 실패 `1`, 인수·사용법 오류 `2`입니다.

## 직접 실행과 배포 빌드

실행 명령·`tsconfig.json`·패키지 설정으로 직접 실행과 빌드를 구분합니다.

- [TS 6](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html)부터 기본값은 `strict: true`와 `types: []`입니다. 상속 설정부터 확인하고 Node.js 전역이 필요하면 `@types/node`를 설치해 `"types": ["node"]`를 명시합니다.
- TS 6에서 폐기 예고한 `baseUrl`은 TS 7(`tsgo`)에서 제거됐습니다. [`paths`](https://www.typescriptlang.org/tsconfig/paths.html)에 설정 파일 기준 상대 경로를 적습니다. 출력 코드의 import는 재작성되지 않습니다.
- [Node.js 타입 제거](https://nodejs.org/api/typescript.html)는 24.12+에서 안정화됐고 26+에서는 `--experimental-transform-types`가 제거됐습니다. `tsconfig.json`을 읽지 않으므로 상대 import에 실제 `.ts` 확장자를 붙이고 `paths` 별칭에 의존하지 않습니다.
- 직접 실행 시 [`erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html)로 변환 문법을 차단하고 `verbatimModuleSyntax`로 타입 전용 import를 구분합니다. 검사용 `noEmit` 구성에서 `allowImportingTsExtensions`를 켭니다.
- Node.js ESM 배포 빌드는 소스의 상대 import에 출력 확장자(`.js`)를 적거나, TS 5.7+에서 [`rewriteRelativeImportExtensions`](https://www.typescriptlang.org/tsconfig/rewriteRelativeImportExtensions.html)로 상대 경로 리터럴의 `.ts`를 `.js`로 변환합니다.
- Node.js는 `node_modules` 아래 `.ts`의 타입을 제거하지 않습니다. `noEmit`은 배포 파일을 만들지 않으므로 설치용 `exports`·`bin`은 별도로 빌드한 JavaScript 산출물을 가리키게 합니다.

## 진단과 배포 검증

1. [Oxlint](https://oxc.rs/docs/guide/usage/linter/cli.html)로 통합 시 설치 버전의 `tsgolint`/`tsrs` 지원을 확인하고 전체 검사에서만 `oxlint --type-check`를 한 번 실행합니다. 별도 `tsc --noEmit`·자동 수정·훅에 중복하지 않습니다.
2. 누락이 의심되면 `--showConfig`의 상속 결과와 `--listFilesOnly`의 참조 파일을 `oxlint --debug files`의 탐색 범위와 대조합니다.
3. 배포용 압축 파일을 [publint](https://publint.dev/)와 [`@arethetypeswrong/cli`](https://github.com/arethetypeswrong/arethetypeswrong.github.io/tree/main/packages/cli)로 검사해 공개 경로별 실행 파일·선언의 모듈 형식을 확인합니다.
4. Node.js ESM 산출물의 상대 import가 확장자까지 실제 배포 파일과 일치하는지 확인합니다. 브라우저 공개 선언은 `@types/node` 없이 타입 검사합니다.
5. 새 소비자 환경에 압축 파일을 설치해 공개 경로 import·CLI 실행·비공개 경로 차단을 검증합니다. 브라우저 프로덕션 번들에 필요한 초기화·스타일만 남는지 확인합니다.
