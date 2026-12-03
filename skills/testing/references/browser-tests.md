# 브라우저 테스트

DOM에 표시한 결과나 사용자 이벤트, 브라우저 API의 동작이 계약이면 브라우저 모드를 선택합니다. 단순 계산은 유닛 테스트로 확인합니다.

- Vitest 브라우저 프로젝트와 프로바이더 패키지를 구성하고 `page`와 `expect.element`의 타입을 사용할 수 있는지 확인합니다.
- 브라우저 파일은 브라우저 프로젝트에서 수집하고 해당 타입 검사에 포함합니다. Node.js 프로젝트의 `exclude`에는 같은 파일 패턴을 넣습니다.

## 버튼 클릭으로 수량 증가

두 파일을 같은 디렉터리에 둡니다. JSX 없이 DOM을 사용하므로 확장자는 `.ts`입니다.

```ts
// create-cart-counter.ts

/**
 * 1에서 시작해 버튼을 누를 때마다 수량이 증가하는 UI를 만듭니다.
 *
 * @returns 문서에 연결되지 않은 요소. 호출자가 DOM에 추가하고 사용 후 제거합니다.
 */
export function createCartCounter(): HTMLElement {
  const root = document.createElement("div");

  let quantity = 1;
  const output = document.createElement("output");
  output.setAttribute("aria-label", "수량");
  output.textContent = String(quantity);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "수량 추가";

  button.addEventListener("click", () => {
    quantity += 1;
    output.textContent = String(quantity);
  });

  root.append(output, button);

  return root;
}
```

```ts
// create-cart-counter.browser.test.ts
import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { createCartCounter } from "./create-cart-counter.ts";

it("수량 추가 버튼을 누르면 화면의 수량이 1 증가합니다", async ({ onTestFinished }) => {
  const counter = createCartCounter();
  onTestFinished(() => counter.remove());

  document.body.append(counter);
  const quantity = page.getByLabelText("수량");

  await expect.element(quantity).toHaveTextContent("1");

  await page.getByRole("button", { name: "수량 추가", exact: true }).click();

  await expect.element(quantity).toHaveTextContent("2");
});
```

## 탐색·조작·단언

| 목적        | 기준                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| 요소 찾기   | `getByRole`이나 `getByLabelText` 우선. 역할과 레이블로 구별하기 어려울 때 테스트 ID 사용              |
| 사용자 조작 | locator의 `click`이나 `fill`, 또는 `vitest/browser`의 `userEvent`를 호출하고 반환된 Promise를 `await` |
| 화면 단언   | `await expect.element(locator)`로 사용자가 볼 수 있는 상태를 기다림                                   |
| 자원 정리   | 테스트가 만든 DOM은 제거하고 렌더러가 복구하지 않는 캐시나 전역 상태는 정리 훅에서 복구               |

`querySelector(...).click()`이나 수동 이벤트 호출로 조작 가능 상태 검사를 우회하지 않습니다.
단언은 사용자가 접근하는 역할과 레이블, 조작 후 화면에 나타난 결과를 기준으로 작성합니다. 접근성 이름이 계약이면 이름도 직접 검증합니다.
화면이 늦게 바뀌면 어떤 요청이나 상태 전이가 끝나야 locator의 조건이 성립하는지 확인합니다. 실패를 감추려고 고정 대기를 넣거나 재시도 횟수를 늘리지 않습니다.

JSX를 쓰는 컴포넌트에는 프레임워크 렌더러와 `.tsx` 확장자를 사용합니다.

| 검증할 동작                          | 실행 환경                                                |
| ------------------------------------ | -------------------------------------------------------- |
| 페이지 전환 또는 인증 UI의 응답 처리 | 실제 앱 구성과 메모리 라우터로 렌더링하고 HTTP 응답 통제 |
| 실제 서버 연결이나 인증 성공         | 앱의 E2E 환경에서 요청하고 응답 확인                     |
| 쿠키나 CORS 정책, 서비스 워커 동작   | 해당 정책이나 워커를 구성한 앱의 E2E 환경                |

## 공통 렌더링과 정리

프로젝트 전체가 같은 시점에 DOM이나 캐시 등 전역 상태를 복구할 때만 `setupFiles`에 정리를 등록합니다.
렌더링 도우미는 자신이 생성한 자원을 정리합니다. HTTP 응답과 렌더링 옵션은 각 테스트에서 지정합니다. 화면 전환이나 중간 언마운트가 시나리오에 있으면 해당 동작과 화면 단언도 본문에 둡니다.

DOM 정리가 `afterEach`에 있고 호출별 캐시·모킹을 사용한다면, 그 캐시·모킹은 이후 `onTestFinished`에서 복구합니다. 다른 의존 관계는 [정리 순서](integration-tests.md#정리-순서와-완료)에 맞춥니다.
같은 `document`·전역 캐시를 변경하는 사례는 `concurrent`로 실행하지 않습니다.

## 참고

- [Vitest 컴포넌트 테스트](https://vitest.dev/guide/browser/component-testing)
- [Playwright 테스트 원칙](https://playwright.dev/docs/best-practices)
