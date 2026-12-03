# 속성 기반 테스트 (Property-Based Testing)

대표 사례는 예제 테스트로 설명하고, 넓은 입력 범위에서 같은 계약이 성립하는지는 속성 기반 테스트(PBT)로 확인합니다. 대표 예제 1~3건과 속성 테스트를 같은 `.test.ts` 파일에 둡니다.

## 적용 판단

| 검증할 계약                                                               | 선택                                                                            |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 파서나 인코더가 원래 값을 복원하는지, 저장한 레코드를 다시 읽을 수 있는지 | 왕복 속성 검증                                                                  |
| 식별자나 경로가 정규화 규칙을 지키는지                                    | 유효 입력과 경계값을 생성해 불변식 검증                                         |
| 정렬이나 중복 제거 결과, 우선순위 병합과 상태 분류가 계약을 지키는지      | 구현과 독립적으로 기대 결과를 설명할 수 있을 때 속성 검증                       |
| 고정 UI 문구나 레이아웃, 특정 시나리오의 회귀                             | 해당 사례를 예제 테스트로 작성                                                  |
| 느린 브라우저 E2E나 응답을 통제할 수 없는 외부 API                        | 외부 호출을 반복하는 속성 테스트는 피하고, 독립적으로 검증할 계산이 있는지 확인 |

## 핵심 속성 패턴

| 패턴                 | 검증식 예                                                      |
| -------------------- | -------------------------------------------------------------- |
| 왕복 (Round-trip)    | `parse(format(x))`가 원본 `x`와 동치                           |
| 멱등성 (Idempotency) | `normalize(normalize(x)) === normalize(x)`                     |
| 불변식 (Invariant)   | 결과 배열에 중복이 없거나, 모든 수치가 허용 범위에 속함        |
| 전역성 (Totality)    | 임의 입력에서도 계약에 명시한 결과나 오류만 반환               |
| 오라클 (Oracle)      | 최적화된 구현과 단순한 기준 모델(`Map` 또는 `Set`)의 동작 일치 |
| 우선순위             | 같은 키에 여러 값이 있으면 상위 설정값을 사용                  |
| 입력 보존            | 호출 후 입력 객체가 이전과 같음                                |

## Vitest + `fast-check` 예제

순수 동기 함수에는 기본 반복 수(`numRuns: 100`)를 사용합니다. 파일 I/O 때문에 비동기 속성 검증이 느리면 실행 시간을 보고 반복 수를 조정합니다(예: 15~30회).

```ts
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { normalizeSlug } from "./normalize-slug.ts";

describe("normalizeSlug", () => {
  it("어떤 문자열을 넣어도 멱등하며 허용 문자만 남깁니다", () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const once = normalizeSlug(input);
        const twice = normalizeSlug(once);

        expect(twice).toBe(once);
        expect(once).toMatch(/^[a-z0-9-]*$/u);
      }),
    );
  });
});
```

## Arbitrary 설계 원칙

- 문자열 패턴은 `fc.stringMatching(...)`으로, 수치 범위는 `fc.integer({ min: 1 })`처럼 생성 시점에 지정합니다. 입력 대부분을 버리는 필터는 피합니다.
- 여러 형태 중 하나를 고를 때는 `fc.oneof(...)`, 필드를 조합할 때는 `fc.record(...)`를 씁니다.
- 축소 중 같은 입력에서 같은 실패가 나도록 속성 콜백마다 상태를 격리합니다. 비동기 파일 I/O에는 콜백 안에서 `await using`으로 임시 디렉터리를 만듭니다.
- 제품 코드의 분기나 수식을 콜백에 복사하지 않습니다. 예를 들어 정규화한 값에 같은 함수를 다시 적용해도 결과가 같은지 확인합니다.

## Shrinking·시드 재현·회귀 승격

`fast-check`는 실패를 발견하면 실패 입력을 더 작은 반례로 축소(shrinking)하고 재현에 필요한 `seed`와 `path`를 출력합니다.

1. 실패 출력의 `{ seed, path }`를 `fc.assert(prop, { seed, path })`에 넣어 로컬에서 결정론적으로 재현합니다.
2. 원인을 수정한 뒤 축소된 반례를 개별 `it`으로 남겨 다음 실행에서도 같은 회귀를 검출합니다.
3. 임시로 고정했던 `path`·`seed`는 제거해 다음 실행이 새로운 입력 공간을 계속 탐색하게 둡니다.

## 참고

- [fast-check 공식 문서](https://fast-check.dev/)
- [fast-check Shrinking 및 Seed 재현](https://fast-check.dev/docs/core-blocks/runners/)
