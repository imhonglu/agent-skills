# 브라우저 테스트

<!-- cspell:words WCAG -->

## 실행 환경 선택

컴포넌트의 입력·렌더링은 실제 브라우저에 컴포넌트를 마운트해 확인합니다.
쿠키, CORS, 서비스 워커, 실제 로그인과 라우팅의 연결은 해당 정책을 적용한 앱에서 E2E로 확인합니다.

- Vitest 4/5의 브라우저 프로바이더는 별도 패키지입니다. Playwright는 `@vitest/browser-playwright`, WebdriverIO는 `@vitest/browser-webdriverio`를 설치된 Vitest 버전과 맞춥니다.
- Playwright 프로바이더라면 `@vitest/browser-playwright`에서 가져온 `playwright()`를 `browser.provider`에 설정하고 `browser.instances`에서 실행할 브라우저를 지정합니다.
- 브라우저 파일은 해당 프로젝트의 수집 범위와 타입 검사에 포함하고 Node.js 프로젝트에서는 제외합니다.
- Vitest 브라우저 모드는 `vitest/browser`의 `page`와 Vitest의 `expect.element`를 사용합니다. Playwright Test에서는 테스트 컨텍스트의 `page`와 `@playwright/test`의 `expect`를 사용합니다.

[Vitest 브라우저 모드](https://vitest.dev/guide/browser/) · [Playwright 프로바이더](https://vitest.dev/guide/browser/playwright)

## 사용자 흐름과 회귀 점검

| 확인할 계약          | 조작과 관찰                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 실제 사용자 상호작용 | 역할과 접근성 이름으로 폼을 찾아 입력·제출하고 사용자에게 보이는 저장 결과를 확인합니다.                                   |
| 초점 이동            | 키보드로 대화상자를 열고 초기 초점, Tab 이동, Escape로 닫은 뒤 호출 버튼으로 돌아오는 초점을 확인합니다.                   |
| 비동기 상태 반영     | 응답을 보류해 진행 표시와 중복 제출 방지를 확인합니다. 성공·실패 응답을 각각 전달해 최종 상태와 재시도 가능 여부를 봅니다. |
| 화면 크기 회귀       | 레이아웃 전환점 전후와 좁은 화면에서 메뉴를 열고 주요 동작을 완료합니다. 잘림이나 가림으로 조작이 막히는지 확인합니다.     |

- Vitest 5의 locator는 기본적으로 텍스트를 정확히 일치시킵니다(`browser.locators.exact: true`). 단일 요소가 필요한 조작에는 엄격한(strict) 매칭이 적용됩니다.
- 같은 이름의 버튼이 여럿이면 대화상자나 행으로 검색 범위를 좁힙니다. `first()`로 중복을 숨기면 순서가 바뀔 때 다른 버튼을 누를 수 있습니다.
- DOM 내부 클래스, 수동 이벤트 전송, 강제 클릭에 의존하지 않습니다. locator 조작을 기다리고, 고정 지연 없이 관찰할 상태를 단언합니다.

### Vitest에서 대화상자 닫기

편집 버튼이 있는 컴포넌트를 렌더링한 뒤 실행합니다. 초점 복귀와 대화상자 닫힘을 모두 관찰합니다.

```ts
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";

const edit = page.getByRole("button", { name: "주소 편집" });
await edit.click();
const dialog = page.getByRole("dialog", { name: "주소 편집" });
await expect.element(dialog.getByRole("textbox", { name: "주소" })).toHaveFocus();
await userEvent.keyboard("{Escape}");
await expect.element(dialog).not.toBeVisible();
await expect.element(edit).toHaveFocus();
```

렌더러가 만든 DOM을 제거한 뒤 캐시와 응답 모킹을 복구합니다. 같은 `document`를 바꾸는 사례는 순차 실행합니다.

## Playwright 접근성 트리 스냅샷

Playwright Test에서 `toMatchAriaSnapshot()`은 접근성 트리의 역할, 이름, 상태와 계층을 YAML로 대조합니다.
다음은 장바구니 화면을 연 테스트 본문에서 주문 요약 영역의 구조를 검증하는 예입니다.

```ts
const summary = page.getByRole("region", { name: "주문 요약" });
await expect(summary).toMatchAriaSnapshot(`
  - region "주문 요약":
    - heading "주문 요약" [level=2]
    - button "결제하기"
`);
```

1. **컴포넌트 경계** — 변동이 잦은 페이지 전체를 캡처하지 않습니다. 검사할 하위 트리만 고르고 초점 이동과 실제 조작 결과는 따로 단언합니다.
2. **PR diff 검토** — 역할·이름·순서의 변화를 요구사항과 대조합니다. 원인을 확인하지 않고 `--update-snapshots`로 일괄 승인하지 않습니다.
3. **WCAG 감사 보완** — `axe-core`로 대비 등 자동 검사 가능한 위반을 추가로 찾습니다. 키보드 탐색과 읽기 순서 등 자동화가 놓치는 동작도 확인합니다.

[ARIA 스냅샷](https://playwright.dev/docs/aria-snapshots) · [Playwright 접근성 테스트](https://playwright.dev/docs/accessibility-testing)

## 실패 추적과 Trace Viewer

실패한 실행만 보존하려면 Vitest의 Playwright 프로바이더에서는 `browser.trace`를, Playwright Test에서는 `use.trace`를 `"retain-on-failure"`로 설정합니다.
수집된 파일을 [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer)에서 엽니다. 예를 들어 `npx playwright show-trace trace.zip`에 실제 파일 경로를 넣습니다.
실패한 조작 직전과 직후의 DOM 스냅샷, 네트워크 응답, 콘솔을 시간순으로 대조해 요소 중복, 가림, 응답 지연을 구분합니다.
추적 파일에 인증 정보나 입력값이 남을 수 있으므로 공유 전에 민감한 내용과 접근 권한을 확인합니다.
