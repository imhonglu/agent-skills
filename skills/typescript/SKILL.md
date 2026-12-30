---
name: typescript
description: TypeScript 타입 추론을 살려 TS 코드를 설계·구현·리팩터링하고 타입 오류, 모듈 export·패키지 exports, using/await using 자원 수명, TSDoc 문서 주석(@defaultValue·@throws·@example·@internal 등 태그), tsconfig·빌드 구성을 다룹니다. 도메인·파일 배치(code-architecture), README·문서 구조(docs-authoring), 테스트 설계(testing), Hono HTTP 앱(hono), Zod 스키마 조합(zod), React 컴포넌트·훅 구현(react)만 요청하면 대상이 아닙니다.
metadata:
  tier: stack
  verified: "2026-12"
---

# TypeScript 설계와 구현

호출부·테스트에서 입출력, 실패 방식과 완료 시점을 확인하고 타입 오류는 최초 유입 지점부터 추적합니다.

## 작업별 참고 문서

아래 조건에 맞는 문서만 작업 전에 **반드시** 읽습니다. 조건이 겹치면 해당 문서를 모두 읽습니다.

- 자원 소유·정리, 취소·병렬 작업 — [자원 수명](references/async-lifecycle.md)
- 공개 경로·실행 환경·CLI·tsconfig·빌드 변경 — [진입점과 배포 검증](references/entry-points.md)
- 공개 API나 비자명한 내부 선언(`@internal` 유틸 포함)의 문서 작성·검토 — [TSDoc](references/tsdoc.md)

## 타입과 외부 입력

- 속성 선언은 `interface`, 유니온·튜플·교차·파생 타입은 `type`을 씁니다. 함께 바뀌는 타입은 원본에서 파생하고 공개 필드는 최소화합니다.
- 공개 함수는 선언문에 매개변수 타입을 적고 화살표 콜백은 문맥으로 추론합니다. 반환 타입은 공개 계약 고정, 재귀·분기 추론 보완, `isolatedDeclarations` 등 선언 생성에 필요할 때 명시합니다.
- `satisfies`로 추론을 유지하며 키·값을 검사합니다. 인자와 결과의 관계는 제네릭으로, 리터럴 보존은 `const` 타입 매개변수로 표현합니다.
- 상태별 필수값은 판별 유니온으로 묶습니다. `strict`에 `exactOptionalPropertyTypes`·`noUncheckedIndexedAccess`는 포함되지 않습니다. 생략과 명시적 `undefined`를 구분하고 인덱스 누락은 분기·기본값·실패로 처리합니다.
- 외부 입력은 `unknown`으로 받아 기존 스키마로 검증합니다. 없으면 `null`·배열 허용 여부, 키 존재, 타입·범위를 확인합니다.
- 임의의 JS 객체는 `Object.hasOwn`으로 필요한 자체 속성을 확인한 뒤 각 값을 한 번만 읽어 평면 객체로 검증합니다. getter 재접근·원본 spread를 금합니다.

## 객체와 자원 수명

- 무상태 연산은 함수, 단일 호출 콜백은 클로저, 직렬화·복제·불변 갱신할 데이터는 일반 객체로 둡니다. 메서드 분리 시 클로저나 래퍼로 `this`를 보존합니다.
- 상태·자원 소유, 상속, `instanceof`, 런타임 캡슐화에는 `class`와 `#private` 필드를 우선합니다. `static async` 초기화는 준비된 인스턴스만 반환하고 실패 시 직접 연 자원을 닫습니다.
- `#private`이 있는 구체 클래스는 구조적 대역을 거부합니다. 최소 구조 타입으로 주입받고 빌린 자원은 소유자가 닫습니다. 소비자가 생성·종료를 맡으면 팩토리를 주입합니다. 테스트 전용 선택적 주입은 피합니다.
- 외부 I/O 클라이언트와 어댑터는 소비자에게 필요한 연산만 담은 구조적 포트 타입으로 공개합니다. 메트릭 레이블과 스팬 이름에만 저카디널리티 기준을 적용합니다. 스팬 속성, 진단 스냅샷, 오류 원인에는 추적 단서를 남기되 비밀값과 지나치게 긴 원문은 가립니다.
- 동기 정리는 `using`, 비동기는 `await using`, 프로토콜이 없으면 `try`/`finally`를 씁니다. 반환할 Promise가 스코프의 자원을 사용하거나 현재 `catch`·`finally`에서 완료를 기다려야 할 때만 `return await`가 필요합니다.
- `catch`에서 `unknown`을 좁히고 오류를 감쌀 때 `{ cause }`를 보존합니다. 사용자 정의 `Error`는 `ErrorOptions`를 받아 `super(message, options)`에 전달합니다.

## 모듈과 공개 경로

- named export가 기본이며 도구가 요구할 때만 default를 씁니다. 타입은 `import type`·`export type`으로 구분합니다.
- 모든 named export는 `export *`, 타입만 공개할 때는 `export type *`를 씁니다. 선별·충돌 해소·별칭·호환성 유지 시 `export { X }`·`export type { X }`로 명시합니다.
- 루트 배럴에서 CLI `main.ts`·내부 도우미를 제외합니다. 환경별 구현은 `/node`·`/browser`·`/testing`에서만 공개합니다. 공개 경로는 `exports`, 명령은 `bin`에 선언합니다.

## 명명과 문서

- 파일명은 주 export에 맞추고 불리언은 긍정형(`is*`·`has*`·`can*`)으로 짓습니다. 준비·분기·반환은 빈 줄로 나눕니다.
- 모든 공개 API(타입·정책 상수 포함)와 비자명한 내부 함수·타입(`@internal` 유틸 포함)의 원본 선언 위에 TSDoc으로 목적과 경계 조건별 동작을 적고, 반환·예외가 자명하지 않으면 `@example`에 대표 정상·경계 결과를 남깁니다. 인라인 주석에는 이유·제약만 남깁니다.

## 함정·검증과 보고

- **중단점** — 요청 범위 밖에서 기존 호출·공개 경로·지원 런타임을 깨야 하면 멈추고 영향과 대안을 제시해 호환 범위를 확인합니다.
- 표준 빌트인으로 래퍼를 대체할 때 인자 평가 순서·횟수, `this`, 콜백 인자, 동기 예외와 Promise 거부의 구분·시점을 보존합니다.
- `as`·`!`·`any`·`@ts-expect-error`·`tsconfig` 완화로 진단을 숨기지 않습니다.
- Node.js 24.12+/26+ 타입 제거 시 `enum`·런타임 `namespace`·생성자 매개변수 속성을 금합니다. TS 7에서 제거된 `baseUrl`은 쓰지 않습니다.
- 타입 진단·런타임 테스트로 변경 전후 정상·거부 호출을 대조합니다. JS 객체 경계는 상속된 필수 속성 거부와 값이 바뀌는 getter의 1회 접근·결과를 검증합니다.
- 공개 계약 변경 시 호출부·TSDoc을 갱신하고 배포 변경 시 설치 후 타입·실행을 검증합니다. 계약·영향, 검사 결과, 미확인 환경·이유, 깨진 호출별 대안을 보고합니다.
