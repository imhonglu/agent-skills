# TSDoc 문법

요약만 있으면 한 줄로 씁니다. 상세 설명이나 블록 태그, 예제가 필요하면 여러 줄로 나눕니다.

| 위치                                                                                                   | 담을 정보                                                  | 예제                                                                |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| 요약과 [`@remarks`](https://tsdoc.org/pages/tags/remarks/)                                             | 목적, 상세 동작과 부수 효과                                | [입력 검증](type-patterns.md#외부-입력)                             |
| 선택 속성·매개변수와 [`@defaultValue`](https://tsdoc.org/pages/tags/defaultvalue/)                     | 허용 범위, 생략의 의미와 기본값                            | [옵션 속성](#옵션과-호출-예제)                                      |
| `@typeParam`, [`@param`](https://tsdoc.org/pages/tags/param/)                                          | 타입 간 관계, 함수 인자의 제약                             | [재시도 입력](implementation-design.md#호출부에서-구분해야-할-의미) |
| [`@returns`](https://tsdoc.org/pages/tags/returns/), [`@throws`](https://tsdoc.org/pages/tags/throws/) | 반환값(실패 값 포함)과 완료 시점, 예외나 Promise 거부 조건 | [비동기 예제](async-patterns.md)                                    |
| [`@example`](https://tsdoc.org/pages/tags/example/)                                                    | 준비 단계, 호출 방법과 기대 결과                           | [호출 예제](#옵션과-호출-예제)                                      |
| [`{@link}`](https://tsdoc.org/pages/tags/link/), [`@see`](https://tsdoc.org/pages/tags/see/)           | 관련 선언과 외부 자료                                      | 옵션과 결과의 타입, 공식 API 문서                                   |

표 순서대로 계약 설명에 필요한 그룹만 사용합니다. `@param`이나 `@returns`가 선언의 타입이나 이름만 되풀이하면 생략합니다. 블록 태그는 새 줄에서 시작하고 그룹 사이와 각 `@example` 앞에는 빈 주석 줄을 둡니다.
선택 속성이나 매개변수의 기본값은 본문에 `(기본: ...)`처럼 적지 않습니다. 빈 주석 줄을 하나 둔 뒤 `` @defaultValue `1` ``처럼 별도 블록 태그로 적습니다.
클래스의 전체 사용 흐름은 [클래스 주석](implementation-design.md#인스턴스가-상태를-소유하는-예제)에 적습니다. 생성자와 메서드에는 각각의 호출 계약을 적습니다.

`@deprecated`에는 대체 API·이전 방법을, 코드 옆 `//`에는 구현 선택의 이유를 적습니다.

## 참조 문법

TSDoc의 선언·외부 URL은 `{@link 대상 | 표시 이름}`으로 연결합니다. 별도 참고 항목은 `@see`에 둡니다.

```ts
/**
 * 목록 순서대로 문구를 이어 붙입니다. 구분자는 {@link JoinLabelsOptions | 옵션}으로 지정합니다.
 *
 * @see {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/join | Array.join의 구분자 처리}
 */
```

## 옵션과 호출 예제

````ts
// join-labels.ts

/** {@link joinLabels}의 구분자와 빈 목록 표시를 정합니다. */
export interface JoinLabelsOptions {
  /**
   * 문구 사이의 구분자입니다.
   *
   * @defaultValue `", "`
   */
  separator?: string;

  /**
   * 빈 목록에 표시할 문구입니다.
   *
   * @defaultValue `"없음"`
   */
  fallback?: string;
}

/**
 * 목록 순서대로 문구를 이어 붙입니다.
 *
 * @returns 합친 문구. 빈 목록이면 설정한 fallback을 반환합니다.
 *
 * @example
 * ```ts
 * import { joinLabels } from "./join-labels.ts";
 *
 * console.log(joinLabels(["읽기", "쓰기"], { separator: " · " })); // "읽기 · 쓰기"
 * console.log(joinLabels([])); // "없음"
 * ```
 *
 * @see {@link JoinLabelsOptions} - 구분자와 빈 목록 표시
 */
export function joinLabels(
  source: readonly string[],
  { separator = ", ", fallback = "없음" }: JoinLabelsOptions = {},
): string {
  if (source.length === 0) {
    return fallback;
  }

  return source.join(separator);
}
````
