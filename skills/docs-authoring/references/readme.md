# README

## 목차

- [루트](#루트)
- [패키지](#패키지)
  - [패키지 유형에 맞추기](#패키지-유형에-맞추기)
  - [설명 배치](#설명-배치)
- [참고](#참고)

두 템플릿의 API와 명령은 해당 저장소에서 제공하는 것으로 바꿉니다. 지원 환경은 설정과 대조하고, 링크는 작성하는 README의 위치에서 확인합니다. 검사 명령이 없으면 그 사실을 밝히고, 실행한 검사만 결과를 기록합니다.

## 루트

루트에는 최초 설치부터 성공 확인까지 두고, 각 패키지의 사용법과 API 설명은 해당 README로 연결합니다.
아래 템플릿은 지정된 Node.js·pnpm이 있고 설치 후 `pnpm check`로 전체 검사하는 저장소를 가정합니다.

````markdown
# example-workspace

앱과 공유 라이브러리를 함께 개발하는 TypeScript 워크스페이스입니다.

## 시작

지정된 Node.js·pnpm을 준비하고 저장소 루트에서 실행합니다.

```sh
pnpm install
pnpm check
```

검사가 종료 코드 0으로 끝나면 성공입니다.

## 안내

- [공유 저장소](libs/example/README.md): 메모리 저장소 사용법과 개발 명령
````

## 패키지

패키지 사용법은 소비자가 준비할 의존성과 실행 환경부터 설명합니다. 이어서 공개 진입점을 호출하는 최소 예제를 둡니다. 기여자가 쓸 검사, 빌드, 배포 명령은 개발 절에 둡니다.
아래는 `libs/example/README.md`의 구성 템플릿입니다. `createStore`와 검사 명령은 설명용이며 실제 공개 API·명령으로 바꿉니다.

````markdown
# @example/store

앱에서 사용하는 메모리 저장소를 제공합니다. Node.js와 브라우저에서 사용할 수 있으며 데이터를 외부에 저장하지 않습니다.

## 사용법

TypeScript 소스를 직접 처리하는 실행 환경·번들러에서 사용합니다.

[저장소 설치](../../README.md#시작) 후 소비 패키지의 `package.json`에 의존성을 추가합니다. 저장소 루트에서 `pnpm install`을 실행합니다.

```json
{
  "dependencies": {
    "@example/store": "workspace:*"
  }
}
```

```ts
import { createStore } from "@example/store";

const store = createStore("ready");

console.log(store.value); // "ready"
```

## 개발

전체 검사는 저장소 루트에서 실행합니다.

```sh
pnpm check
```

저장소 루트에서 다음 명령으로 이 패키지의 런타임 테스트만 실행합니다.

```sh
pnpm test --project @example/store
```
````

패키지별 테스트 명령의 프로젝트 이름은 저장소의 Vitest 설정과 대조합니다. [Vitest 프로젝트 선택](https://vitest.dev/guide/projects.html#running-tests)

### 패키지 유형에 맞추기

| 유형       | 준비와 실행                                      | 기대 결과                     |
| ---------- | ------------------------------------------------ | ----------------------------- |
| 라이브러리 | 설치 후 공개 진입점을 호출하는 예제              | 호출 결과                     |
| 앱         | 환경 변수와 외부 서비스를 준비하고 실행하는 명령 | 접속 방법과 확인할 화면       |
| 개발 도구  | `bin` 실행 명령과 필수 인자·옵션을 포함한 예제   | 출력 위치와 형식, 변경된 파일 |

CLI 사용법에는 `pnpm example-cli --help`처럼 워크스페이스 루트에서 실행할 `bin` 명령 하나를 적습니다. 파일 인수의 상대 경로는 호출자의 현재 작업 디렉터리(`cwd`)를 기준으로 해석한다고 밝힙니다.
`stdout`으로 전달하는 결과 데이터의 형식과 `stderr`에 쓰는 진행·오류 로그를 구분합니다. 종료 코드는 `0`(성공), `1`(런타임 오류나 검증 실패), `2`(인자나 사용법 오류)처럼 값마다 의미를 적습니다.

배포하거나 데이터를 바꾸는 명령 앞에는 필요한 권한과 변경 대상을 명시합니다.

### 설명 배치

| 독자의 질문               | 작성 위치        | 담을 내용                                               |
| ------------------------- | ---------------- | ------------------------------------------------------- |
| 어떤 진입점을 쓰나?       | 사용법           | `/browser`와 `/testing`의 용도, 실행 환경과 초기화 조건 |
| 무엇을 준비하나?          | 준비와 설정      | 필수 옵션, 옵션 생략 시 동작, `.env.example` 링크       |
| 왜 이 설정을 쓰나?        | 설계 근거        | 저장 방식과 `sideEffects` 설정을 선택한 이유, 해당 파일 |
| 어떻게 빌드하고 배포하나? | 개발             | 실행 명령과 상세 절차를 담은 절의 링크                  |
| 어떤 제약이 있나?         | 제약과 문제 해결 | 지원 범위, 증상별 원인과 해결 방법                      |

링크는 문서 위치에서 해석합니다. 위 템플릿의 `../../README.md#시작`은 `libs/example/README.md` 기준이므로 다른 깊이에 복사하면 상대 경로도 바꿉니다.

## 참고

### 작성 안내

- [GitHub README 안내](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)
- [npm 패키지 README 안내](https://docs.npmjs.com/about-package-readme-files/)

### 구성 예제

- [Fluent UI의 라이브러리 사용 예제](https://github.com/microsoft/fluentui/blob/master/packages/react-components/react-components/README.md)
- [create-vite의 도구 실행 예제](https://github.com/vitejs/vite/blob/main/packages/create-vite/README.md)
