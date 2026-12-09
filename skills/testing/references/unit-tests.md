# 유닛 테스트

외부 자원을 쓰지 않는 계산이나 분기는 실제 함수를 호출해 검증합니다. 같은 계약에서 입력만 바뀌면 `it.each`나 `it.for`에 값을 나열합니다. 준비 절차나 기대 동작이 달라지면 별도 `it`로 나눕니다.

정적 설정의 필드나 배열 리터럴을 기댓값에 복사해 대조하지 않습니다.
예를 들어 매니페스트의 아이콘 경로는 빌드 산출물에서 해당 경로에 파일이 있는지 확인합니다.
경로 분류 규칙은 설정 파일에서 콜백을 꺼내지 말고 순수 함수로 분리해 일치하는 경로와 비슷하지만 일치하지 않는 경로로 테스트합니다.
외부 설정값을 해석하는 파서도 순수 함수로 분리해 정규화 결과와 거부할 입력을 확인합니다.

배송비는 주문 금액이 30,000원 이상이면 무료이고, 미만이면 3,000원입니다. 테스트 표에 경계값 전후의 배송비를 직접 적어 구현 상수나 조건식이 잘못 바뀌면 실패하게 합니다.

```ts
// get-shipping-fee.ts

const FREE_SHIPPING_THRESHOLD = 30_000;
const STANDARD_SHIPPING_FEE = 3_000;

/**
 * 주문 금액에 따른 배송비를 원 단위로 계산합니다.
 *
 * @param orderTotal - 0 이상의 유한한 주문 금액(원)
 *
 * @returns 30,000원 이상이면 0원, 미만이면 3,000원
 * @throws RangeError - 주문 금액이 음수이거나 유한한 수가 아닌 경우
 */
export function getShippingFee(orderTotal: number): number {
  if (!Number.isFinite(orderTotal) || orderTotal < 0) {
    throw new RangeError("주문 금액은 0 이상의 유한한 수여야 합니다.");
  }

  return orderTotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
}
```

```ts
// get-shipping-fee.test.ts
import { describe, expect, it } from "vitest";

import { getShippingFee } from "./get-shipping-fee.ts";

describe("getShippingFee", () => {
  it.each([
    { total: 0, expected: 3_000 },
    { total: 29_999, expected: 3_000 },
    { total: 30_000, expected: 0 },
    { total: 30_001, expected: 0 },
  ])("주문 금액 $total원이면 배송비는 $expected원입니다", ({ total, expected }) => {
    const fee = getShippingFee(total);

    expect(fee).toBe(expected);
  });

  it.each([
    { label: "음수", total: -1 },
    { label: "NaN", total: Number.NaN },
    { label: "Infinity", total: Number.POSITIVE_INFINITY },
  ])("유효하지 않은 주문 금액($label)을 거부합니다", ({ total }) => {
    expect(() => getShippingFee(total)).toThrow(RangeError);
  });
});
```

음수와 `NaN`, `Infinity`도 `number`이므로 실패 입력에 타입 우회는 필요하지 않습니다.

## 분기 없는 판별 유니온 좁히기와 인라인 팩토리

테스트에서 `if (result.kind !== "ready") return;`으로 빠져나가면 잘못된 결과에도 테스트가 통과합니다. 아래처럼 `assert`를 쓰면 종류가 다를 때 그 자리에서 실패하고, 일치할 때만 좁혀진 타입으로 `id`를 확인합니다.

```ts
import { assert, expect, it } from "vitest";

it("성공 결과에서 생성된 식별자를 반환합니다", () => {
  const result = parseOrderResult({ ok: true, id: "ord-1" });

  assert(result.kind === "ready");
  expect(result.id).toBe("ord-1");
});
```

반복되는 필수 필드는 로컬 팩토리(`createOrder(overrides)`)로 묶을 수 있습니다. 어떤 값 때문에 사례가 통과하거나 실패하는지 알 수 있도록 단언에 영향을 주는 필드는 테스트 본문에 적습니다.

## 참고

- [it.each](https://vitest.dev/api/test#test-each)
- [toThrow](https://vitest.dev/api/expect#tothrow)
- [Vitest assert](https://vitest.dev/api/assert)
