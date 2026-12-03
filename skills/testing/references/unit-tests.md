# 유닛 테스트

외부 자원 없는 계산·분기 계약은 실제 함수로 검증합니다. 입력만 다르면 `it.each`·`it.for`, 준비나 결과의 의미가 다르면 별도 `it`로 나눕니다.

아래 계약은 주문 금액 30,000원 이상 무료, 미만 3,000원입니다. 기대값은 계약의 금액을 쓰며, 구현의 상수를 import하거나 같은 조건식을 다시 계산하지 않습니다.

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

음수·`NaN`·`Infinity`도 `number`이므로 실패 입력에 타입 우회는 필요하지 않습니다.

## 분기 없는 판별 유니온 좁히기와 인라인 팩토리

테스트 본문에 `if (result.kind !== "ready") return;`처럼 조건문을 두면 분기가 통과해 단언이 건너뛰어질 수 있습니다. Vitest의 `assert`로 타입을 좁히면 분기 없이 실패 시 즉시 중단됩니다.

```ts
import { assert, expect, it } from "vitest";

it("성공 결과에서 생성된 식별자를 반환합니다", () => {
  const result = parseOrderResult({ ok: true, id: "ord-1" });

  assert(result.kind === "ready");
  expect(result.id).toBe("ord-1");
});
```

반복되는 필수 보일러플레이트 필드만 로컬 팩토리(`createOrder(overrides)`)로 숨기고, 해당 시나리오의 단언에 직접 영향을 주는 필드는 반드시 테스트 본문에 명시합니다.

## 참고

- [it.each](https://vitest.dev/api/test#test-each)
- [toThrow](https://vitest.dev/api/expect#tothrow)
- [Vitest assert](https://vitest.dev/api/assert)
