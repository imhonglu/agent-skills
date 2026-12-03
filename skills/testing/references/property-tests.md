# 속성 기반 테스트 (Property-Based Testing)

예제 기반 테스트가 대표 시나리오의 가독성과 계약을 고정한다면, 속성 기반 테스트(PBT)는 무작위·경계 입력 공간 전체에서 **항상 참이어야 하는 불변식**을 검증해 사람이 놓치는 엣지 케이스를 찾아냅니다.

## 적용 판단

| 적합한 대상                                                     | 적합하지 않은 대상                                         |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| 파서·인코더·직렬화·저장소 왕복(round-trip)                      | 고정 UI 문구·레이아웃·단일 시나리오 회귀                   |
| 식별자·경로·입력 검증기와 정규화 함수                           | 외부 네트워크·느린 브라우저 E2E·비결정적 외부 API          |
| 중복 제거·정렬·우선순위 병합·상태 분류기(total classifier)      | 속성을 쓰려다 제품 로직을 그대로 재구현해야 하는 경우      |

속성 테스트만으로 예제 테스트를 대체하지 않습니다. 읽기 쉬운 대표 예제 1~3건과 속성 테스트를 같은 `.test.ts` 파일에 함께 둡니다.

## 핵심 속성 패턴

| 패턴               | 검증식 예                                                                 |
| ------------------ | ------------------------------------------------------------------------- |
| 왕복 (Round-trip)  | `parse(format(x))`가 원본 `x`와 동치; `save` 후 `load`가 원본 레코드 복원 |
| 멱등성 (Idempotency) | `normalize(normalize(x)) === normalize(x)`; 중복 폴백 추가 결과가 동일    |
| 불변식 (Invariant) | 결과 배열의 고유성·범위(`>= 0`)·경로 탈출 차단(`dirname(p) === baseDir`)  |
| 전역성 (Totality)  | 임의 입력에서 예상 외 예외(`TypeError` 등) 없이 계약된 결과·오류만 반환   |
| 오라클 (Oracle)    | 최적화된 구현과 단순 기준 모델(`Map`·`Set`)의 동작 일치                   |
| 우선순위·불변 입력 | 상위 오버라이드가 하위 설정보다 우선; 호출 후 입력 객체 미변이            |

## Vitest + `fast-check` 예제

순수 동기 함수는 기본 반복 수(`numRuns: 100`)로, 파일시스템 I/O가 포함된 비동기 속성은 실행 시간을 통제해 `numRuns`를 낮춰(`15~30`) 실행합니다.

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

- **생성 시점에 제약**: `fc.string().filter(...)`처럼 탈락률이 높은 필터 대신 `fc.stringMatching(...)`·`fc.integer({ min: 1 })`·`fc.oneof(...)`·`fc.record(...)`로 유효 도메인 입력을 직접 조합합니다.
- **순수성 유지**: 속성 콜백 안에서 외부 상태를 변이하면 Shrinking(반례 축소) 결과가 흔들립니다. 비동기 I/O 속성은 각 실행마다 `await using` 임시 디렉터리로 격리합니다.
- **오라클 안티패턴 금지**: 제품 코드의 분기·수식을 속성 콜백에 복사하지 않고 외부 계약(왕복·멱등·포함 관계·예외 경계)으로 검증합니다.

## Shrinking·시드 재현·회귀 승격

`fast-check`는 실패를 발견하면 최소 반례로 자동 축소(shrinking)하고 `seed`·`path`를 출력합니다.

1. 실패 출력의 `{ seed, path }`를 `fc.assert(prop, { seed, path })`에 넣어 로컬에서 결정론적으로 재현합니다.
2. 원인을 수정한 뒤 **축소된 최소 반례를 영구적인 예제 기반 `it` 회귀 테스트로 승격**합니다.
3. 임시로 고정했던 `path`·`seed`는 제거해 다음 실행이 새로운 입력 공간을 계속 탐색하게 둡니다.

## 참고

- [fast-check 공식 문서](https://fast-check.dev/)
- [fast-check Shrinking 및 Seed 재현](https://fast-check.dev/docs/core-blocks/runners/)
