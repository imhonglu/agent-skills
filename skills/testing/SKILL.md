---
name: testing
description: 코드·API·UI의 검증 계약·시나리오·격리 범위를 설계하고 테스트(Vitest 등)를 작성·수정합니다. 구현 전 검증 계획, 유닛·통합·브라우저·타입·속성 기반(property-based) 테스트 추가, 반복 준비 공통화와 실패 분석·회귀 검증에 사용합니다. 에이전트 지침의 실행 비교 평가는 대상이 아닙니다.
---

# 테스트 설계·작성

기존 테스트 도구·파일 관례를 유지하고, 없는 곳에는 아래 기본값을 적용합니다. Vitest API는 [공식 문서 색인](https://vitest.dev/llms.txt)에서 설치 버전의 동작과 대조하며, 테스트 도우미에 맞추려고 제품 API의 비동기·수명 계약을 바꾸지 않습니다.

## 작업별 기준

### 범위·파일 선택

요구사항·공개 계약에서 정상·경계(빈 문자열·공백·유니코드·`0`/`NaN`/경로 이탈·중복 등)·실패 사례를 정하고, 사례별 입력·기대 결과·실제 의존성과 격리 방법을 결정합니다.

| 검증할 계약                            | 수준·파일명 예                                  | 참고 예제                                                              |
| -------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------- |
| 외부 자원 없는 계산·분기·상태 전이     | 유닛: `get-shipping-fee.test.ts`                | [유닛 테스트](references/unit-tests.md)                                |
| 입력 공간 전체의 불변식·왕복·멱등·분류 | 속성 기반: 일반 `.test.ts` 내 `fc.assert` 병행  | [속성 기반 테스트](references/property-tests.md)                       |
| 실제 저장·조회, 모듈·DB·HTTP 연동      | 통합: `save-note.integration.test.ts`           | [통합 테스트](references/integration-tests.md)                         |
| 전체 사용자·CLI 흐름의 종단 간 검증    | E2E: 루트 `e2e/<시나리오>.e2e.ts`               | [실제 환경·배포물](references/integration-tests.md#실제-환경과-배포물) |
| DOM·이벤트·브라우저 API                | 브라우저: `create-cart-counter.browser.test.ts` | [브라우저 테스트](references/browser-tests.md)                         |
| 공개 API의 타입·추론                   | 일반 `.test.ts` 내 `expectTypeOf` 병행          | [값과 타입 검증](references/type-tests.md)                             |

- 유닛·통합·속성·타입 테스트는 구현 가까이에 `.test.ts`/`.test.tsx`로 두어 Vitest 기본 탐색을 그대로 활용하고, 격리·실행 비용이 달라 분리할 때만 `.integration.test.ts`를 씁니다(타입·속성 전용 접미사 금지).
- E2E 테스트는 저장소 또는 패키지 루트의 `e2e/*.e2e.ts`에 두고 별도 실행 스크립트나 프로젝트로 분리합니다(배치 경계는 `code-architecture` 기준). 브라우저 테스트는 브라우저 프로젝트의 `include`·`exclude`에 맞춥니다.

### 사례 작성 (린 테스트 원칙)

테스트 코드는 단순하고 추상화 없이 즉시 읽혀야 합니다. 사례별 핵심 입력·응답·기대값·단언은 테스트 본문이나 바로 보이는 데이터 표에 둡니다(도우미 내부의 숨은 기본값·단언 금지; 반복 보일러플레이트 필드만 로컬 `createX(overrides)` 팩토리로 축약).

- `describe`는 대상, `it`은 조건과 기대 결과를 나타내고 **AAA(준비·실행·단언)**를 빈 줄로 구분합니다.
- **테스트 본문 내 분기·반복 금지**: `if`·`for`·조기 `return`·`try/catch`를 넣지 않습니다. 판별 유니온 좁히기는 Vitest의 `assert(result.kind === ...)` 또는 전체 객체 단언을 씁니다([유닛 테스트](references/unit-tests.md)).
- 입력만 달라지면 `it.each`·`it.for`, 시나리오가 다르면 별도 `it`(시나리오당 1 `it`)로 나눕니다. 대표 사례는 예제 테스트로 두고, 넓은 입력 조합의 불변식은 [속성 기반 테스트](references/property-tests.md)로 보완합니다.

### 준비·격리·공통화

검증 대상은 실제 구현을 쓰고, 범위 밖 의존성의 실패·순서 재현이나 외부 상태 격리가 필요할 때만 대체합니다.
시간·난수는 시드나 고정값으로 통제하고, 가변 입력·파일·임시 Git 저장소·포트는 사례별로 격리해 자원 획득 직후 정리를 등록합니다(저장소 본체의 `.git`이나 작업 트리를 오염시키지 않음).

- Disposable 자원은 `using`·`await using`([파일 I/O](references/integration-tests.md#실제-파일에-저장한-메모-다시-읽기)), 공유 훅 수명은 [수명과 훅 선택](references/integration-tests.md#수명과-훅-선택), 비동기 순서·함수/모듈/시간 모킹은 [모킹](references/mocking.md)을 따릅니다.
- [`concurrent`](https://vitest.dev/guide/parallelism.html#test-parallelism)는 공유 상태를 바꾸지 않는 테스트에만 쓰고 콜백의 `{ expect }`로 단언합니다(전역 모킹·가짜 시계 사례 제외).
- 검증 경계·소유자·수명이 같은 준비만 묶고, 실패 입력 보정·숨은 단언·숨은 재시도를 추가하지 않습니다.
  - 한 파일 전용 준비 → 해당 테스트 파일 / 같은 소유 영역 공통 → `<domain>/testing/<helper>.ts`(책임당 단일 파일, 한 파일 몰아넣기 금지) / 독립 자식 프로그램 → 가까운 `fixtures/<프로그램>/`
  - **도구 네이티브 호환 2층 설계**: 핵심 도우미는 순수 데이터 팩토리나 표준 `AsyncDisposable`(`await using`)로 도구 비종속 구현하고, 반복되는 격리 자원은 **Vitest `test.extend(...)`**(또는 Playwright `base.extend(...)`) fixture로 감싸 `let` + `beforeEach` 전역 상태 없이 재사용합니다([Fixture 조합 예제](references/integration-tests.md#vitest-testextend-fixture와-asyncdisposable-조합)).

### 단언 선택

호출자가 관찰할 반환값·오류·상태 변화·부수 효과를 요구 계약에서 직접 구한 기대값으로 검증합니다(구현 수식·내부 상수 복사 금지).

| 대상           | 기준                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| 원시값·객체    | 원시·동일성 `toBe`, 정확한 구조 `toStrictEqual`, 관심 공개 필드만 `objectContaining`                    |
| 오류·비동기    | 동기 `expect(() => run()).toThrow(...)`, 비동기 `await expect(run()).rejects.toThrow(...)` / `resolves` |
| 상태 변화 대기 | 완료 Promise `await`, 조회만 가능하면 읽기 전용 `await expect.poll(...)`, 브라우저는 `expect.element`   |
| 호출·스냅샷    | 호출 자체가 외부 계약이면 `toHaveBeenCalledWith`; 작고 안정적인 인라인 스냅샷만 허용(차이 직접 검토)    |

- 예외 검증에 `try/catch`를 쓰지 않습니다. 정확한 계약이 있으면 `toBeDefined()`나 헐거운 단일 토큰 `toContain` 대신 구체 값·플래그-값 쌍을 단언합니다.

### 실패 분석·회귀 검증

가장 작은 사례로 재현하고, 재현 불가 경계만 [실제 환경·배포물](references/integration-tests.md#실제-환경과-배포물)로 검증합니다.

- 요구사항 변경 → 기대값 갱신 / 구현 결함 → 수정 전 실패·수정 후 통과 확인 / 순서·시간 의존 → 공유 상태·대기 조건 확인 / 단언 신뢰성 불명확 → 격리 사본에서 분기를 깨 실패 확인
- 통과를 위한 단언 완화·임의 대기·재시도·`skip`은 추가하지 않습니다.

## 검증과 보고

[파일 포함과 검사 명령](references/type-tests.md#파일-포함과-검사-명령)으로 런타임 수집과 타입 진단 대상을 각각 확인합니다. 전체 검사에 포함된 단계는 반복하지 않습니다.
실행한 명령·결과, 수정 전 재현 여부, 미실행·미확인 환경을 보고합니다.

## 참고

- [Vitest 단언](https://vitest.dev/api/expect)
- [JavaScript Testing Best Practices 한국어판](https://github.com/goldbergyoni/javascript-testing-best-practices/blob/master/readme.kr.md)
- [fast-check 공식 문서](https://fast-check.dev/)
