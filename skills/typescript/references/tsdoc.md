# 공개 API와 내부 선언의 계약을 기록하는 TSDoc

## 주석 구조와 태그 순서

모든 공개 API(함수·클래스·타입·정책 상수 등)의 원본 선언 바로 위에 `/** ... */`로 목적을 적습니다.
내부 함수·타입도 이름과 시그니처만으로 알기 어려운 계약이나 경계 조건, 기본값, 예외가 있으면 같은 형식으로 기록합니다.
요약만 있으면 한 줄로 마칩니다. 동작을 설명할 때는 필요한 태그만 다음 순서로 붙이고 그룹 사이에 빈 주석 줄을 둡니다.

1. 첫 문장은 호출자가 얻는 결과를 요약합니다. 부수 효과, 실행 순서, 소유권 제약은 `@remarks`에 씁니다.
2. `@typeParam T - 설명`과 `@param name - 설명`에 타입 간 관계와 입력 제약을 적습니다. 시그니처에서 보이는 타입을 반복하지 않습니다.
3. [`@defaultValue`](https://tsdoc.org/pages/tags/defaultvalue/)는 **클래스·인터페이스의 속성이나 필드에만** 씁니다. 매개변수를 생략했을 때의 동작은 해당 `@param`에 적습니다.
4. `@returns`에 반환값의 의미와 비동기 작업의 완료 시점을 적습니다. [`@throws`](https://tsdoc.org/pages/tags/throws/)에는 예외 유형과 발생 조건을 함께 적고 동기 예외와 Promise 거부를 구분합니다.
5. `@deprecated`에는 대체 API와 이전 방법을 적습니다. `@example`과 같은 줄에 제목을 쓰고 다음 줄에서 들여쓰기 없이 예제 코드 펜스를 엽니다. `@see`에는 관련 선언을 연결합니다.
6. 수정자와 릴리스 태그는 마지막에 모읍니다. 뒤에 설명을 붙이지 않습니다.

## 문법과 예외 조건

- 블록 태그는 주석 줄 앞에서 시작합니다. 인라인 태그는 본문 안에 `{@link Class.member}`처럼 씁니다.
- JSDoc의 `@template`, `@return`, `@default`, `@param {string} id`, `@param [id=1]` 표기를 쓰지 않습니다. 중첩 옵션은 `@param options.limit` 대신 옵션 인터페이스의 해당 속성에 설명합니다.
- 예외 유형마다 `@throws` 블록을 나눕니다. 사용자 정의 예외는 `@throws {@link InputError}` 다음 줄에 발생 조건을 씁니다. 내장 예외 이름은 코드 스팬으로 감쌉니다.
- 실패를 결과값으로 돌려주면 그 분기는 `@returns`에 적습니다. 구현에서 오류를 변환하면 외부로 전달되는 예외와 원인 보존 여부를 적습니다.
- `get`/`set` 쌍은 `get`에 읽기와 쓰기 계약을 함께 씁니다. 내부 메모는 `@privateRemarks`에 적습니다. 구현을 그대로 서술한 주석은 지우고 인라인 주석에는 비자명한 설계 이유·제약·우회 근거만 남깁니다.
- 제네릭이나 중괄호, 패키지 이름의 `@`처럼 파서가 해석할 수 있는 문자는 코드 스팬으로 감쌉니다. 예제 안의 `*/`도 주석을 닫으므로 `"*" + "/"`처럼 나눕니다.

## 옵션과 예외 예제

````ts
/** {@link takePage}가 한 번에 반환할 항목 수를 정합니다. */
export interface PageOptions {
  /**
   * 첫 페이지에 포함할 최대 항목 수입니다.
   *
   * @defaultValue `20`
   */
  limit?: number;
}

/**
 * 입력 순서대로 첫 페이지의 항목을 복사합니다.
 *
 * @typeParam T - 반환 배열에도 유지할 원소 타입입니다.
 * @param items - 페이지를 구성할 원본 목록입니다.
 * @param options - 생략하면 기본 페이지 크기를 적용합니다.
 *
 * @returns 항목이 한도보다 적으면 전체 목록의 얕은 복사본을 반환합니다.
 * @throws `RangeError`
 * `limit`이 양의 안전한 정수가 아니면 발생합니다.
 *
 * @example 첫 두 항목 선택
 * ```ts
 * import { takePage } from "./take-page.ts";
 *
 * console.log(takePage([1, 2, 3], { limit: 2 })); // [1, 2]
 * ```
 *
 * @see {@link PageOptions}
 */
export function takePage<T>(items: readonly T[], { limit = 20 }: PageOptions = {}): T[] {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("페이지 크기는 양의 안전한 정수여야 합니다.");
  }

  return items.slice(0, limit);
}
````

## 참조와 문서 상속

- [`{@link target | 표시 이름}`](https://tsdoc.org/pages/tags/link/)의 대상은 공개 이름을 기준으로 찾습니다. 외부 선언은 `pkg#Symbol`, `@scope/pkg#Class.member`처럼 지정합니다.
- `@see`는 대상마다 별도 블록에 `@see {@link PageOptions}`처럼 링크를 명시합니다.
- [`{@inheritDoc Class.member}`](https://tsdoc.org/pages/tags/inheritdoc/)는 주석마다 최대 한 번 씁니다. 별도 요약이나 `@remarks`를 덧붙이지 않습니다.
- 상속 범위는 요약, `@remarks`, `@param`, `@typeParam`, `@returns`입니다. 예외, 기본값, 예제, 폐기 안내와 릴리스 태그는 필요하면 다시 적습니다.

## 릴리스와 패키지 문서

- `@public`, `@beta`, `@alpha`, `@internal` 중 선언당 최대 하나를 씁니다. 공개 시그니처에 더 낮은 공개 수준의 타입을 노출하지 않습니다.
- `@packageDocumentation`은 진입점 최상단의 첫 문서 주석에만 둡니다. 개별 선언의 설명과 분리하고 패키지 주석에 릴리스 태그를 붙이지 않습니다.
- `readonly`와 `override`는 TypeScript 키워드를 우선합니다. 문서 수정자가 필요하면 프로젝트의 TSDoc 설정과 생성 도구가 해당 태그를 지원하는지 확인합니다.
- 문서 생성 결과에서 링크와 상속된 설명을 확인합니다. 예제는 공개 시그니처로 실행해 기본값과 실패 조건이 실제 동작과 일치하는지 대조합니다.

[TSDoc 태그 종류](https://tsdoc.org/pages/spec/tag_kinds/) · [API Extractor 주석 문법](https://api-extractor.com/pages/tsdoc/doc_comment_syntax/)
