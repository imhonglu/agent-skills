# 값과 타입 검증

공개 제네릭·유니온·타입 유틸리티의 추론 결과가 계약이면 같은 입력의 값과 타입을 함께 단언합니다.
값은 Vitest 실행으로, `expectTypeOf`는 해당 파일을 포함한 타입 진단으로 검증합니다. 일반 Vitest 실행은 TypeScript를 변환할 뿐 타입 오류를 검사하지 않습니다.

## 첫 원소의 값과 추론 결과

두 파일을 같은 디렉터리에 둡니다.

```ts
// first-item.ts

/**
 * 목록을 변경하지 않고 첫 원소를 반환합니다.
 *
 * @typeParam T - 목록 원소의 타입
 *
 * @returns 첫 원소. 빈 목록이면 undefined
 */
export function firstItem<T>(items: readonly T[]): T | undefined {
  return items[0];
}
```

```ts
// first-item.test.ts
import { expect, expectTypeOf, it } from "vitest";

import { firstItem } from "./first-item.ts";

it("읽기 전용 목록의 첫 상태를 반환합니다", () => {
  const statuses = ["pending", "paid"] as const;

  const status = firstItem(statuses);

  expect(status).toBe("pending");
  expectTypeOf(status).toEqualTypeOf<"pending" | "paid" | undefined>();
});

it("빈 목록이면 undefined를 반환합니다", () => {
  const values: number[] = [];

  const value = firstItem(values);

  expect(value).toBeUndefined();
  expectTypeOf(value).toEqualTypeOf<number | undefined>();
});
```

기대 타입은 공개 계약에 따라 직접 명시합니다. `ReturnType<typeof firstItem>`을 쓰면 잘못된 반환 타입 변경도 따라가 회귀를 잡지 못합니다. 값·타입 단언은 같은 사례에 두어 입력별 추론 보장을 드러냅니다.

## 파일 포함과 검사 명령

Vitest의 테스트 수집과 컴파일러의 타입 진단을 따로 확인합니다. 같은 파일이 두 검사에 모두 포함돼야 값과 타입을 함께 검증할 수 있습니다.

1. `package.json`에서 테스트 명령이 실행하는 Vitest 프로젝트를 찾습니다. 해당 프로젝트의 `include`와 `exclude`가 `first-item.test.ts`를 수집하는지 확인합니다.
2. 타입 진단 명령이 읽는 tsconfig에 테스트 파일이 포함되는지 확인합니다. Node.js용 설정과 브라우저용 설정을 나눴다면 해당 테스트의 설정이 검사 단계에 연결돼야 합니다.
3. 저장소가 정의한 검사를 실행합니다. 예를 들어 루트의 `pnpm check`에 `oxlint --type-check`와 런타임 테스트가 모두 들어 있으면 이 명령으로 검증합니다. 별도 `pnpm typecheck` 스크립트를 가정하거나 같은 진단을 다시 실행하지 않습니다.

타입 진단에 포함된 파일이 불분명할 때만 아래 명령으로 확인합니다. 예제의 두 파일은 `libs/example/src/`에 있으며, 실제 작업에서는 대상 프로젝트 경로를 씁니다.

```sh
package_path=libs/example
pnpm exec tsc --project "$package_path/tsconfig.json" --showConfig
pnpm exec tsc --project "$package_path/tsconfig.json" --listFilesOnly
```

첫 명령으로 상속을 반영한 설정을 읽고 둘째 명령의 목록에서 `first-item.ts`와 `first-item.test.ts`를 찾습니다. 두 명령은 타입 진단을 실행하지 않습니다.

파일이 빠졌다면 검사 범위를 고칩니다. 타입 단언 실패를 감추려고 런타임 수집에서 제외하거나 파일 접미사를 바꾸지 않습니다.
실행 결과에서 대상 파일의 테스트가 수집돼 통과했는지와 타입 진단 결과를 각각 확인합니다. `passWithNoTests`로 수집 사례가 0개여도 명령은 성공할 수 있습니다.

## 참고

- [Vitest 타입 테스트](https://vitest.dev/guide/testing-types)
- [expectTypeOf](https://vitest.dev/api/expect-typeof)
- [TypeScript CLI의 설정·파일 목록 옵션](https://www.typescriptlang.org/docs/handbook/compiler-options.html#cli-commands)
- [TypeScript include](https://www.typescriptlang.org/tsconfig/include.html)
- [TypeScript exclude와 import 포함](https://www.typescriptlang.org/tsconfig/exclude.html)
