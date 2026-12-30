# 공개 API와 내부 선언의 TSDoc

원본 선언 바로 위에 `/** ... */`를 씁니다. `@internal` 도메인 유틸을 포함한 비자명한 내부 함수·타입도 시그니처에 드러나지 않는 경계 조건·기본값·예외를 구체적으로 설명합니다.

## 태그 순서

요약만 있으면 한 줄로 씁니다. 필요한 태그만 순서대로 쓰고 그룹 사이에 빈 주석 줄을 둡니다.

1. 결과를 한 문장으로 요약하고 부수 효과·실행 순서·소유권 제약은 `@remarks`에 적습니다.
2. `@typeParam T - 설명`에 타입 간 관계를, `@param name - 설명`에 입력 제약과 생략 시 동작을 적습니다. 시그니처의 타입은 반복하지 않습니다.
3. [`@defaultValue`](https://tsdoc.org/pages/tags/defaultvalue/)는 **클래스·인터페이스의 속성이나 필드에만** 씁니다.
4. `@returns`에 반환값의 의미·비동기 완료 시점·값으로 반환하는 실패를 적습니다. [`@throws`](https://tsdoc.org/pages/tags/throws/)에서는 동기 예외와 Promise 거부를 구분합니다.
5. `@deprecated`에 대체 API와 이전 방법을 적습니다. `@example` 옆에 제목을 쓰고 다음 줄 첫 칸에 코드 펜스를 엽니다. `@see`로 관련 선언을 연결합니다.
6. 수정자와 릴리스 태그는 마지막에 모으고 설명을 덧붙이지 않습니다.

## 문법과 예외

- 블록 태그는 주석 줄 앞에, `{@link Class.member}` 같은 인라인 태그는 본문 안에 씁니다.
- JSDoc 표기 `@template`·`@return`·`@default`·`@param {string} id`·`@param [id=1]`·`@param options.limit`은 쓰지 않습니다. 중첩 옵션은 옵션 인터페이스의 해당 속성에 설명합니다.
- 예외 유형별로 `@throws`를 나눕니다. 사용자 정의 예외는 `{@link ...}` 뒤 다음 줄에 조건을 쓰고 내장 예외는 이름을 코드 스팬으로 감쌉니다. 오류 변환 시 최종 예외와 원인 보존 여부를 적습니다.
- 변환·정규화·경계 분기 등으로 결과가 자명하지 않으면 `@internal` 도메인 유틸도 한 줄 요약에 그치지 않고 `@example`에 대표 정상·경계 입력과 기대 결과(반환값·예외·방출값, 예: `// => ...`)를 적어 구현 없이 동작을 예측할 수 있게 합니다. 이름과 시그니처만으로 결과가 명확한 단순 선언·단순 타입 가드는 예제를 생략합니다.
- `get`/`set` 쌍은 `get`에 읽기·쓰기 계약을 모읍니다. 내부 메모는 `@privateRemarks`에, 우회 근거는 인라인 주석에 남깁니다.
- 파서와 충돌하는 제네릭·중괄호·패키지명의 `@`는 코드 스팬으로 감쌉니다. 예제 안의 `*/`도 주석을 닫으므로 `"*" + "/"`로 나눕니다.

## 참조·상속·릴리스

- [`{@link target | 표시 이름}`](https://tsdoc.org/pages/tags/link/)은 공개 이름을 참조합니다. 외부 대상은 `pkg#Symbol`·`@scope/pkg#Class.member`로 지정하고 `@see {@link PageOptions}`처럼 대상별 블록을 둡니다.
- [`{@inheritDoc Class.member}`](https://tsdoc.org/pages/tags/inheritdoc/)는 주석당 최대 한 번 쓰고 별도 요약·`@remarks`를 붙이지 않습니다. 요약·`@remarks`·`@param`·`@typeParam`·`@returns`만 상속하므로 예외·기본값·예제·폐기 안내·릴리스 태그는 필요하면 다시 적습니다.
- 선언당 `@public`·`@beta`·`@alpha`·`@internal` 중 최대 하나만 씁니다. `@internal` 선언은 모든 공개 진입점(루트 배럴·서브패스)과 공개 시그니처에 노출하지 않습니다. 공개 시그니처에는 해당 API보다 공개 수준이 낮은 타입을 쓰지 않습니다.
- `@packageDocumentation`은 진입점 최상단 첫 문서 주석에만 둡니다. 개별 선언과 분리하고 패키지 주석에는 릴리스 태그를 붙이지 않습니다.
- TypeScript `readonly`·`override`를 우선하고 문서 수정자는 프로젝트 TSDoc 설정과 생성 도구의 지원을 확인합니다.
- 생성 문서의 링크와 상속 내용을 확인하고 공개 시그니처로 예제를 실행해 기본값과 실패 조건을 대조합니다.

[TSDoc 태그 종류](https://tsdoc.org/pages/spec/tag_kinds/) · [API Extractor 주석 문법](https://api-extractor.com/pages/tsdoc/doc_comment_syntax/)
