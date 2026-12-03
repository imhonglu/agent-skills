# TSDoc 문법

## 목차

- [주석 구조와 태그 순서](#주석-구조와-태그-순서)
- [JSDoc과 다른 엄격한 문법 규칙](#jsdoc과-다른-엄격한-문법-규칙)
- [참조와 문서 상속](#참조와-문서-상속)
- [릴리스·수정자 태그와 패키지 문서](#릴리스수정자-태그와-패키지-문서)
- [옵션·제네릭·예외 예제](#옵션제네릭예외-예제)
- [참고](#참고)

## 주석 구조와 태그 순서

- **블록 태그**는 주석 줄의 맨 앞에서 시작합니다. 다음 블록 태그나 수정자 태그 앞까지가 그 태그의 본문입니다.
- **인라인 태그**는 요약이나 블록 본문에서 `{@link JoinLabelsOptions}`처럼 중괄호로 감쌉니다.
- **수정자 태그**는 내용 없는 플래그입니다. 주석 맨 아래에 모으고 뒤에 문장을 붙이지 않습니다.

요약만 있으면 선언 바로 위에 `/** ... */` 한 줄로 씁니다. 상세한 계약이 필요하면 아래 순서를 권장합니다. 그룹 사이에는 빈 주석 줄을 둡니다.

| 태그                                                                                                     | 적을 내용                                                                                      |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 요약, [`@remarks`](https://tsdoc.org/pages/tags/remarks/)                                                | 첫 블록 앞에서 목적을 한 문장으로 요약합니다. 상세한 동작과 부수 효과는 `@remarks`에 적습니다. |
| [`@typeParam`](https://tsdoc.org/pages/tags/typeparam/), [`@param`](https://tsdoc.org/pages/tags/param/) | 타입 매개변수 간 관계와 인자의 제약을 적습니다. 선언에서 알 수 있는 타입은 생략합니다.         |
| [`@defaultValue`](https://tsdoc.org/pages/tags/defaultvalue/)                                            | 클래스·인터페이스의 필드나 속성에 값을 지정하지 않았을 때 적용되는 기본값을 적습니다.          |
| [`@returns`](https://tsdoc.org/pages/tags/returns/), [`@throws`](https://tsdoc.org/pages/tags/throws/)   | 반환값의 의미나 비동기 작업의 완료 시점, 예외가 발생하거나 Promise가 거부되는 조건을 적습니다. |
| [`@deprecated`](https://tsdoc.org/pages/tags/deprecated/)                                                | 대체 API와 이전 방법을 문장으로 적습니다.                                                      |
| [`@example`](https://tsdoc.org/pages/tags/example/)                                                      | 같은 줄에는 예제 제목을 씁니다. 사용 사례마다 블록을 추가할 수 있습니다.                       |
| [`{@link}`](https://tsdoc.org/pages/tags/link/), [`@see`](https://tsdoc.org/pages/tags/see/)             | 본문에서 선언을 참조할 때는 `{@link}`를, 별도 참고 항목에는 `@see`를 씁니다.                   |
| [수정자·릴리스 태그](https://tsdoc.org/pages/spec/tag_kinds/#modifier-tags)                              | 모든 본문이 끝난 뒤 마지막 줄에 둡니다.                                                        |

내부 유지보수 메모는 공개 문서 출력에서 제외되는 [`@privateRemarks`](https://tsdoc.org/pages/tags/privateremarks/)에 적습니다. 구현을 선택한 이유는 해당 코드 옆 `//` 주석에 남깁니다.
`get`/`set` 접근자 쌍은 한 속성이므로 `get`에만 읽기와 쓰기 동작을 문서화합니다.

## JSDoc과 다른 엄격한 문법 규칙

| 잘못된 표기 (JSDoc 등)                                                | 올바른 TSDoc                                                                                                                                                   |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@param {string} id`, `@param [id=1]`, `@param opt.a`                 | `@param id - 설명`처럼 이름과 설명 사이에 하이픈 `-`을 씁니다. 중첩 속성은 옵션 `interface`의 해당 속성에 문서화합니다.                                        |
| `@template T`                                                         | `@typeParam T - 설명`                                                                                                                                          |
| `@return`                                                             | `@returns`                                                                                                                                                     |
| `@default`, 함수 선언이나 매개변수의 `@defaultValue`                  | `@defaultValue`는 클래스·인터페이스의 속성이나 필드에만 씁니다. 매개변수 생략 시 동작은 해당 `@param`에 설명합니다.                                            |
| `@throws {MyError}`                                                   | `@throws {@link MyError}` 다음 줄에 발생 조건을 적습니다. 예외 유형마다 블록을 나누고, 내장 예외는 `` `TypeError` ``처럼 코드 스팬이나 일반 이름으로 적습니다. |
| `@example console.log(1)`                                             | `@example 빈 목록 처리` 다음 줄에 들여쓰기 없이 ` ```ts ` 코드 펜스를 엽니다.                                                                                  |
| 본문에 그대로 쓴 `Array<T>`, `{ cause }`, `x > 0`, `@scope/pkg`, `\n` | `` `Array<T>` ``처럼 한 줄짜리 백틱 코드 스팬으로 감쌉니다. 일반 문장에서는 `\<`, `\>`, `\{`, `\}`, `\@`, `\\`처럼 이스케이프합니다.                           |
| 빈 `@deprecated`                                                      | `@deprecated 새 호출부에서는 {@link joinLabels}를 사용하세요.`처럼 이전 방법을 적습니다.                                                                       |

예제의 문자열 안에 있는 `*/`도 바깥 주석을 닫습니다. 닫는 기호 자체를 보여 줄 때는 `"*" + "/"`처럼 나누어 씁니다.

## 참조와 문서 상속

`{@link target | 표시 이름}`에서 표시 이름은 생략할 수 있습니다. 로컬 `Symbol`과 `Class.member`는 패키지 진입점에서 내보낸 이름을 기준으로 찾습니다.
외부 선언은 `pkg#Symbol` 또는 `@scope/pkg#Class.member`로 지정합니다. URL에는 `https://`처럼 `scheme://`가 필요합니다.
`@see`는 항목당 한 블록을 씁니다. 뒤에 적은 이름이나 URL은 자동 링크되지 않으므로 `@see {@link JoinLabelsOptions}`처럼 대상을 연결합니다.

[`{@inheritDoc}`](https://tsdoc.org/pages/tags/inheritdoc/)은 `{@inheritDoc Class.member}`처럼 주석당 최대 한 번 씁니다. 같은 주석에 요약이나 `@remarks`를 따로 쓰지 않습니다.
복사되는 내용은 요약, `@remarks`, `@param`, `@typeParam`, `@returns`뿐입니다. `@defaultValue`, `@example`, `@deprecated`와 릴리스 태그는 해당 선언에 필요하면 다시 적습니다.

## 릴리스·수정자 태그와 패키지 문서

- 릴리스 태그는 공개 수준이 높은 순으로 [`@public`](https://tsdoc.org/pages/tags/public/), [`@beta`](https://tsdoc.org/pages/tags/beta/), [`@alpha`](https://tsdoc.org/pages/tags/alpha/), [`@internal`](https://tsdoc.org/pages/tags/internal/)입니다. 선언당 최대 하나만 붙입니다. 별도 표기가 없는 멤버는 컨테이너의 공개 수준을 재귀적으로 상속합니다.
- API 시그니처에는 해당 API보다 공개 수준이 낮은 타입을 노출하지 않습니다. 예를 들어 `@public` 함수는 `@beta` 타입을 반환할 수 없습니다. TypeScript의 `stripInternal`은 `@internal` 선언을 `.d.ts` 출력에서 제외하고, API Extractor는 릴리스 태그에 따라 배포용 선언을 선별합니다.
- [`@packageDocumentation`](https://tsdoc.org/pages/tags/packagedocumentation/)은 패키지 진입점 최상단의 첫 `/** ... */` 주석에만 둡니다. 개별 export의 주석은 분리하고 패키지 주석에는 릴리스 태그를 붙이지 않습니다.
- 소스에서 읽기 전용이나 재정의를 표현할 때는 TypeScript의 `readonly`, `override` 키워드를 우선합니다. 문서에만 이 계약을 표시할 때는 [`@readonly`](https://tsdoc.org/pages/tags/readonly/), [`@override`](https://tsdoc.org/pages/tags/override/)를 씁니다.
- 상속이나 재정의를 금지하는 계약에는 [`@sealed`](https://tsdoc.org/pages/tags/sealed/), 멤버 재정의를 허용하는 계약에는 [`@virtual`](https://tsdoc.org/pages/tags/virtual/)을 씁니다. 핸들러를 등록할 이벤트 객체를 반환하는 속성은 [`@eventProperty`](https://tsdoc.org/pages/tags/eventproperty/)로 표시합니다. 이 수정자도 주석 맨 아래에 후속 문장 없이 둡니다.

## 옵션·제네릭·예외 예제

````ts
// join-labels.ts

/** 항목을 표시할 문구로 변환하지 못하면 발생합니다. */
export class LabelFormatError extends Error {}

/** {@link joinLabels}에서 항목을 표시하고 결합하는 방법을 정합니다. */
export interface JoinLabelsOptions<T = string> {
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

  /**
   * 항목 하나를 표시할 문구로 바꿉니다.
   *
   * @defaultValue `String`
   */
  format?: (item: T) => string;
}

/**
 * 항목을 문구로 바꿔 목록 순서대로 이어 붙입니다.
 *
 * @typeParam T - 목록의 원소이자 `format`이 받는 항목의 타입입니다.
 * @param source - 표시할 순서대로 담은 항목입니다.
 * @param options - 항목의 표시 형식과 구분자, 빈 목록에 쓸 문구를 정합니다.
 *
 * @returns 합친 문구입니다. 빈 목록이면 `fallback`을 반환합니다.
 * @throws {@link LabelFormatError}
 * `format`이 예외를 던지면 발생합니다. 원래 예외는 `cause`에 보존합니다.
 *
 * @example 번호에 단위 붙이기와 빈 목록 처리
 * ```ts
 * import { joinLabels } from "./join-labels.ts";
 *
 * console.log(joinLabels([1, 2], { format: (n) => `${n}번` })); // "1번, 2번"
 * console.log(joinLabels([])); // "없음"
 * ```
 *
 * @see {@link JoinLabelsOptions}
 */
export function joinLabels<T>(source: readonly T[], options: JoinLabelsOptions<T> = {}): string {
  const { separator = ", ", fallback = "없음", format = String } = options;
  if (source.length === 0) {
    return fallback;
  }

  const labels = source.map((item) => {
    try {
      return format(item);
    } catch (error: unknown) {
      throw new LabelFormatError("항목을 문구로 변환할 수 없습니다.", { cause: error });
    }
  });

  return labels.join(separator);
}
````

## 참고

- [TSDoc 태그 종류](https://tsdoc.org/pages/spec/tag_kinds/)
- [TSDoc 표준화 그룹](https://tsdoc.org/pages/spec/standardization_groups/)
- [API Extractor TSDoc 문법](https://api-extractor.com/pages/tsdoc/doc_comment_syntax/)
- [TypeDoc의 `@example` 처리](https://typedoc.org/documents/Tags._example.html)
