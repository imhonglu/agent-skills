---
name: typescript
description: TypeScript의 API·타입 추론·타입 안전성·모듈 export 문법·비동기 수명·TSDoc과 TS 패키지 exports·타입 검사·빌드 구성을 설계하고 구현합니다. TS/TSX 구현·리팩터링·타입 오류 수정에 사용합니다. 도메인 경계·언어 무관 디렉터리 배치 설계(code-architecture)와 테스트 시나리오 작성(testing)은 대상이 아닙니다.
---

# TypeScript 설계·구현

함수·타입·export 규칙은 사용자 기본값이며 명시한 예외에서만 다른 형태를 선택합니다.
도메인 경계와 언어 무관 파일·디렉터리 배치(단일 진입 파일, `<domain>/types/`, `<domain>/testing/`, 단일 배럴)는 `code-architecture` 기준을 따르고, 이 스킬은 TypeScript 고유의 문법·타입·비동기·패키지 구성을 다룹니다.
공개 API를 바꾸거나 파일을 옮기면 입력·반환·오류·수명 계약과 TSDoc·테스트·호출부를 함께 갱신합니다.

## 기본 선언

위치만으로 의미를 구별하기 어려운 선택 인자가 여러 개면 이름 있는 옵션 객체로 묶고, 입력 하나나 의미가 분명한 필수 위치 인자는 그대로 둡니다.

- 공개 함수는 함수 선언을, 콜백은 화살표 함수를 기본으로 합니다(동적 `this`나 도구 규약이 필요할 때만 예외).
- 기본값 계산에서 외부 상태를 변경하지 않습니다.
- 준비·분기·반환·출력 사이에는 빈 줄을 두고, 블록 첫머리는 띄우지 않습니다.

| 이름                | 예                                             |
| ------------------- | ---------------------------------------------- |
| 변수·함수·인스턴스  | `source`, `joinLabels`, `isReady`              |
| 타입·클래스         | `JoinLabelsOptions`, `User`                    |
| 정책 상수·고정 목록 | `ACCESS_LEVELS`; 일반 `const` 변수는 camelCase |

## 작업별 기준

### 구현 선택

호출 사이 보존할 상태가 없으면 함수, 인스턴스별 가변 상태·자원 수명이 있으면 클래스나 클로저, 구체 구현을 숨길 때는 팩토리 함수를 사용합니다([구현 선택 예제](references/implementation-design.md)).
표준 API·설치된 라이브러리가 필요한 계약을 제공하면 그대로 쓰고, 계약이 다를 때만 얇은 어댑터를 둡니다.

### TypeScript 모듈 export와 패키지 구성

- named export를 기본으로 하고(도구 요구 시에만 default export), 타입 전용 의존성은 `import type`·`export type`으로 표시합니다.
- 루트 배럴(`src/index.ts`)에서 런타임 모듈은 `export *`, 타입 전용 모듈(`<domain>/types/*.ts`)은 `export type *`로 직접 재수출합니다([단일 배럴](references/entry-points.md#단일-배럴), 환경 격리·소비자 테스트 도우미에는 [추가 배럴](references/entry-points.md#분리가-필요한-배럴)).

| 작업                                      | 참고 문서                                                            |
| ----------------------------------------- | -------------------------------------------------------------------- |
| 패키지 생성·의존성·검사 연결              | [패키지 구성](references/package-configuration.md)                   |
| `exports`·환경별 구현·부수 효과·실행 명령 | [진입점 설정](references/entry-points.md)                            |
| 빌드·릴리스 책임과 실행 검증              | [빌드와 릴리스](references/package-configuration.md#빌드와-릴리스)   |
| 타입 환경 분리·파일 탐색·경로 별칭        | [타입 검사 범위](references/package-configuration.md#타입-검사-범위) |

### 타입

상세 예제는 [입력 검증·상태·읽기 전용·고정 값](references/type-patterns.md)과 [계약 파생·제네릭·타입 오류 검증](references/type-reuse.md)을 따릅니다.

- 직접 선언하는 객체 계약은 `interface`, 유니온·튜플·교차·매핑·조건부·유틸리티 파생 계약은 `type`으로 표현합니다.
- 함수 매개변수 타입은 명시하고 콜백은 문맥 추론을 활용합니다. 반환 타입은 공개 계약이나 추론이 모호한 분기·재귀에서만 명시합니다.
- 외부 입력은 `unknown`에서 검증하고, 런타임 근거 없는 `as`·`!`·`any` 단언을 쓰지 않습니다.
- 인덱스 조회의 `undefined`를 분기·기본값·명시적 실패로 처리하고, 리터럴 보존이 필요한 제네릭에는 `const` 타입 매개변수를 씁니다.
- 타입 제거(Node.js 직접 실행) 환경에서는 `enum`·런타임 `namespace`·생성자 매개변수 속성을 쓰지 않습니다.

### 비동기·오류

응답 검증·병렬 I/O는 [비동기 예제](references/async-patterns.md), 수명은 [비동기 수명 예제](references/async-lifecycle.md)를 따릅니다.

- 독립 작업은 `Promise.all`, 순차 의존은 `await`, 한도가 있는 병렬 작업은 동시 실행 수를 제한합니다.
- `catch (error: unknown)`에서 `instanceof` 등으로 좁혀 처리하고(`as Error` 금지), 감싼 원인은 `{ cause }`로 보존합니다.
- 값으로 실패를 반환하는 API는 판별 유니온 판별자로 분기합니다.
- 자원 정리는 `using`·`await using` 또는 `try`/`finally`를 쓰고, `catch`·`finally` 안에서 완료를 기다릴 때만 `return await`를 유지합니다.

### TSDoc

공개 API·공유 도우미는 소유 선언 바로 위에 [TSDoc 문법](references/tsdoc.md)대로 작성합니다.

## 결과 확인

- 기존 검사 명령으로 타입 진단·런타임 테스트를 실행하고 중복 단계는 반복하지 않습니다.
- 배럴·진입점 변경 시 공개 경로 import와 비공개·실행 진입점 미노출을 확인하고, 범위 포함 여부는 [타입 검사 범위](references/package-configuration.md#타입-검사-범위)로 진단합니다.
- 빌드·배포 변경은 실제 산출물과 소비자 실행으로 검증하고, 바뀐 실행 예제는 대상 환경에서 검증 후 임시 파일을 정리합니다.
- 실행한 명령·결과와 미실행 범위·이유를 보고합니다.

## 참고

- [Google TypeScript Style Guide: 함수·선택 인자·exports·interface](https://google.github.io/styleguide/tsguide.html)
