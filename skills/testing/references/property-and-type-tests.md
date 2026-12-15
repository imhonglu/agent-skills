# 속성 기반 테스트와 타입 테스트

## 속성 선택

대표 예제는 입력과 기대 결과를 명시하고, 속성 기반 테스트(PBT)는 입력 범위 전체에서 유지할 관계를 검증합니다.

| 검증 대상        | 독립적으로 확인할 속성                       |
| ---------------- | -------------------------------------------- |
| 파서와 직렬화    | 유효한 값의 왕복 보존과 잘못된 입력의 거부   |
| 정규화           | 멱등성, 출력 형식, 유효한 입력의 정보 보존   |
| 정렬과 중복 제거 | 순서, 원소 보존, 독립적인 기준 모델과의 일치 |
| 비동기 상태 갱신 | 완료 순서가 달라져도 유지해야 하는 최종 상태 |

## 슬러그의 빈 출력 결함 검출

멱등성과 허용 문자만 검사하면 항상 `""`를 반환하는 구현도 통과합니다.
ASCII 영숫자가 하나라도 있으면 결과가 비어 있지 않아야 한다는 계약을 별도로 검증합니다.
임의 문자열 두 개 사이에 비공백 영숫자 토큰을 넣어 매번 이 조건을 검사합니다. 구분자만 남기는 결과도 거부합니다.

```ts
import fc from "fast-check";
import { expect, it } from "vitest";

import { normalizeSlug } from "./normalize-slug.ts";

it("슬러그를 다시 정규화해도 같고 영숫자가 있으면 결과가 남는다", () => {
  const token = fc.stringMatching(/^[A-Za-z0-9]+$/u);

  fc.assert(
    fc.property(fc.string(), token, fc.string(), (prefix, word, suffix) => {
      const slug = normalizeSlug(prefix);
      expect(normalizeSlug(slug)).toBe(slug);
      expect(slug).toMatch(/^[a-z0-9-]*$/u);

      expect(normalizeSlug(word)).not.toBe("");
      const withToken = normalizeSlug(prefix + word + suffix);
      expect(withToken).not.toBe("");
      expect(withToken).toMatch(/[a-z0-9]/u);
    }),
  );
});
```

빈 입력과 공백만 있는 입력은 제품에서 정한 기대값을 별도 예제로 고정합니다.

## fast-check v4의 비동기 실행 순서

`fc.asyncProperty`에 `fc.scheduler()`를 전달해 요청 완료 순서가 뒤섞이는 경우를 탐색합니다.
각 실행과 반례 축소마다 검색 인스턴스를 새로 만들고, 마지막에 요청한 검색어가 표시되는지 확인합니다.

```ts
import fc from "fast-check";
import { expect, it } from "vitest";

import { createSearch } from "./create-search.ts";

it("이전 요청이 늦게 끝나도 마지막 검색 결과를 표시한다", async () => {
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), async (scheduler) => {
      const load = scheduler.scheduleFunction((query: string) => Promise.resolve(query));
      const search = createSearch(load);

      const first = search.run("first");
      const last = search.run("last");
      await scheduler.waitFor(Promise.all([first, last]));

      expect(search.current()).toBe("last");
    }),
  );
});
```

`scheduleFunction`은 반환된 Promise의 완료 순서를 제어합니다. 함수 호출 자체나 스케줄러에 맡기지 않은 외부 I/O의 순서까지 바꾸지는 않습니다.
`fc.assert`와 스케줄러의 완료를 모두 기다립니다. 예약한 응답을 먼저 직접 기다리면 스케줄러가 진행하지 못할 수 있습니다.

### 플러그인 격리와 재현

- 기본 플러그인의 영향을 분리할 때는 `noDefaultPlugins: true`, 전역 등록 플러그인을 배제할 때는 `noGlobalPlugins: true`를 사용합니다. 설치 버전이 지원하는 옵션을 확인하고 필요한 실행에만 적용합니다.
- 실패 시 출력된 `seed`와 `path`를 `fc.assert(property, { seed, path })`에 넣어 같은 반례를 재현합니다. 동시성 실패는 작업 순서도 기록합니다.
- 축소된 반례를 개별 회귀 사례로 남기고 임시 시드 고정을 제거합니다. 입력을 대부분 버리는 필터는 생성기의 범위 제약으로 바꿉니다.

[fast-check 실행 옵션](https://fast-check.dev/docs/configuration/) · [경합 조건 테스트](https://fast-check.dev/docs/advanced/race-conditions/)

## TypeScript의 공개 타입 계약

`expectTypeOf`의 기대 타입은 호출자가 의존하는 계약에서 직접 작성합니다. 대상 함수의 `ReturnType`을 다시 기대 타입으로 쓰면 잘못된 변경을 따라갑니다.

| 의도             | 단언                                                         | 판정 기준                                        |
| ---------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| 정확한 동일성    | `expectTypeOf(status).toEqualTypeOf<OrderStatus>()`          | 유니온 멤버의 추가와 누락을 모두 검출            |
| 할당 가능성      | `expectTypeOf(order).toExtend<{ id: string }>()`             | 실제 타입을 기대 타입에 할당할 수 있는지 확인    |
| 일부 필드의 구조 | `expectTypeOf(order).toMatchObjectType<{ total: number }>()` | 지정한 속성의 타입을 대조하고 나머지 필드는 허용 |

폐기된 `.toMatchTypeOf()`로 할당 가능성을 검사하던 코드는 `.toExtend<T>()`로 옮깁니다.
공개 제네릭은 구체적인 입력으로 호출해 값과 추론 타입을 함께 확인합니다. 빈 입력에서 발생하는 `undefined`도 계약에 포함합니다.

Vitest의 일반 런타임 실행은 타입 오류를 검사하지 않습니다. 테스트가 실행 대상에 수집됐는지와 해당 파일이 타입 진단에 포함됐는지 각각 확인합니다.

[Vitest 타입 테스트](https://vitest.dev/guide/testing-types) · [expectTypeOf](https://vitest.dev/api/expect-typeof)
