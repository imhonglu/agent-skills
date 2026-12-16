# Vitest 픽스처와 자원 격리

## 수명에 맞는 정리 방법

- 한 사례 본문에서 사용을 마치면 `using`이나 `await using`으로 정리합니다. 준비 훅 안에서 선언하면 본문이 시작되기 전에 해제됩니다.
- `beforeEach`에서 얻어 본문까지 유지할 자원은 해당 컨텍스트의 `onTestFinished`에 즉시 등록합니다. 등록한 함수는 `afterEach` 이후 역순으로 실행됩니다.
- 반복되는 준비는 Vitest 5 Builder의 `test.extend`로 묶습니다. 픽스처의 두 번째 인자에서 받은 `onCleanup`은 픽스처당 한 번만 호출할 수 있습니다. 자원이 여러 개면 하나의 정리 스택으로 묶습니다.

[Vitest 테스트 컨텍스트와 픽스처](https://vitest.dev/guide/test-context) · [정리 훅](https://vitest.dev/api/hooks.html#ontestfinished)

## 불변 템플릿과 사례별 사본

초기화 비용이 큰 디렉터리는 `scope: "file"`로 파일당 한 번 준비합니다. 초기화가 끝난 원본에는 쓰지 않습니다.
여러 파일에서 재사용하려면 `scope: "worker"`를 고려하되, 실행 풀과 파일 격리 설정에서 실제로 같은 인스턴스를 공유하는지 먼저 확인합니다.

다음 예제는 [임시 디렉터리](https://nodejs.org/api/fs.html#fspromisesmkdtempdisposableprefix-options)와 [정리 스택](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/AsyncDisposableStack)을 지원하는 Node.js용입니다.
템플릿 기록과 복사 전에 정리를 등록합니다. Vitest 5.1의 Builder는 준비 함수가 값을 반환하기 전에 실패하면 `onCleanup`까지 도달하지 못하므로, 그 경우에는 즉시 직접 해제합니다.

```ts
import { cp, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { test } from "vitest";

async function prepareDirectory(
  onCleanup: (cleanup: () => Promise<void>) => void,
  prepare: (path: string) => Promise<void>,
) {
  const resources = new AsyncDisposableStack();
  const dir = resources.use(await mkdtempDisposable(join(tmpdir(), "case-")));
  onCleanup(() => resources.disposeAsync());

  try {
    await prepare(dir.path);
    return dir.path;
  } catch (error) {
    await resources.disposeAsync();
    throw error;
  }
}

const fileTest = test
  .extend("template", { scope: "file" }, async ({}, { onCleanup }) => {
    return prepareDirectory(onCleanup, (path) => writeFile(join(path, "state"), "initial"));
  })
  .extend("workDir", async ({ template }, { onCleanup }) => {
    return prepareDirectory(onCleanup, (path) => cp(template, path, { recursive: true }));
  });

fileTest.concurrent(
  "사본에 기록해도 초기 상태를 보존한다",
  async ({ template, workDir, expect }) => {
    const state = join(workDir, "state");
    expect(await readFile(state, "utf8")).toBe("initial");
    await writeFile(state, "changed");
    expect(await readFile(join(template, "state"), "utf8")).toBe("initial");
  },
);
```

이미 비운 스택의 `disposeAsync()`를 종료 훅이 다시 호출해도 같은 자원을 두 번 해제하지 않습니다.
DB를 공유할 때도 사례별 스키마나 트랜잭션으로 분리합니다. 별도 연결의 쓰기와 파일 생성은 롤백 범위 밖이므로 따로 정리합니다.

## 모킹과 병렬 실행

- 전역 모킹, 환경 변수, 가짜 시계를 바꾸면 `.concurrent` 없이 기본 순차 `it`을 씁니다. 상위 설정이 병렬이면 `describe("시계", { concurrent: false }, ...)`로 순차 실행을 명시합니다. Vitest 5.1.2에는 `describe.sequential`도 없습니다.
- Vitest 5의 [`clearMocks: true` 기본값](https://vitest.dev/config/clearmocks) 때문에 새 사례가 시작될 때 호출 기록이 초기화됩니다. `it.concurrent`의 비동기 대기 중 다른 사례가 시작되면 로컬 `vi.fn`의 `mock.calls`도 사라질 수 있습니다.
- 병렬 사례는 컨텍스트의 `{ expect }`로 단언합니다. 호출 기록이 필요하면 사례 안의 배열에 인자를 쌓는 클로저를 주입하거나 순차 실행합니다.
- `vi.mock`은 import보다 먼저 처리됩니다. 팩토리가 공유하는 값은 `vi.hoisted`에서 준비합니다. `vi.mocked`는 타입만 바꾸며, 같은 모듈 내부의 직접 호출은 외부 모킹으로 교체되지 않습니다.
- `mockClear()`는 호출 기록만, `mockReset()`은 구현까지 초기화합니다. `vi.spyOn`으로 바꾼 메서드는 `mockRestore()`로 복구합니다. 모듈 캐시 초기화만으로 모킹 등록이 해제되지 않습니다.
- 마지막 사용이 끝나면 `vi.stubEnv`는 `vi.unstubAllEnvs()`로, `vi.stubGlobal`은 `vi.unstubAllGlobals()`로 복구합니다.

[테스트 병렬 실행](https://vitest.dev/guide/parallelism) · [모듈 모킹](https://vitest.dev/guide/mocking/modules) · [모킹과 복구 API](https://vitest.dev/api/vi)

## 시계와 자식 프로세스

`vi.setSystemTime`으로 시각을 바꿔도 타이머 콜백은 실행되지 않습니다. 콜백까지 진행하려면 `await vi.advanceTimersByTimeAsync(ms)`를 씁니다.
`vi.useFakeTimers()` 직후 해당 사례의 `onTestFinished`에 `vi.useRealTimers()`를 호출하는 정리 함수를 등록합니다.

부모의 가짜 시계는 자식 프로세스에 전달되지 않습니다. 실제 시그널과 유휴 타임아웃은 자식의 준비 신호를 기다린 뒤 실시간으로 검증합니다.
프로세스 기동 시간과 작업 제한 시간을 분리하고 종료 코드나 시그널, 스트림 종료를 확인합니다.

## 실패와 타임아웃 뒤 정리

테스트 타임아웃만으로 진행 중인 작업이 취소되지는 않습니다.

1. 취소를 요청하고, 응답 순서를 제어하려고 `Promise.withResolvers()`로 보류한 작업은 단언이 실패해도 해제합니다.
2. 시작한 작업을 `await Promise.allSettled(tasks)`로 모두 기다립니다. 첫 거부 직후 파일을 지우면 남은 작업이 다시 쓸 수 있습니다.
3. 스트림과 서버의 종료를 기다린 뒤 임시 자원을 회수합니다. 거부 결과를 각각 검사해 의도한 취소와 이미 단언한 실패 외의 오류를 전파합니다.

## 실행 성능

[실행 단계별 시간](https://vitest.dev/guide/improving-performance)을 측정해 변환·모듈 로드·테스트 본문 중 병목부터 찾습니다.
본문이 느리면 반복된 서버 기동, 자식 프로세스 생성, 직렬 I/O의 비용을 따로 비교합니다.
실행 풀이나 격리 설정은 실측 이득이 있고 파일 순서를 섞어도 상태가 누출되지 않을 때만 변경합니다.
