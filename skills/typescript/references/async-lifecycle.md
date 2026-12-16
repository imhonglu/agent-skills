# 비동기 자원 수명과 오류 처리

## 정리 책임 결정

- **직접 연 자원**은 획득 직후 정리 절차를 등록합니다. 두 번째 자원 획득이나 준비 단계에서 실패해도 먼저 연 자원은 닫혀야 합니다.
- **주입받은 자원**은 명시적으로 소유권을 넘겨받은 경우에만 닫습니다. 빌린 자원까지 `using`으로 선언하면 호출자가 재사용할 수 없습니다.
- **소유권을 넘길 때**는 비동기 팩토리가 직접 연 자원을 초기화 실패 시 닫습니다. 준비가 끝난 인스턴스를 반환하면 이후에는 인스턴스가 닫습니다. 반환할 자원을 팩토리의 `using`에 묶지 않습니다.
- 종료와 사용이 겹칠 수 있다면 종료를 시작할 때 새 작업을 차단합니다. 이미 시작한 작업을 기다리고 중복 종료 요청에는 같은 정리 Promise를 반환합니다.

## 반환 전에 기다리기

`using`은 `Symbol.dispose`를 호출하고 `await using`은 `Symbol.asyncDispose`를 통한 비동기 정리를 기다립니다.
`await using file = await open(...)`에서 오른쪽 `await`는 획득을 기다립니다. 왼쪽 `await`는 스코프를 떠날 때 정리를 기다립니다.
둘 다 반환식에서 시작한 작업의 완료를 보장하지 않습니다.

```ts
import { open } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";

/**
 * 현재 위치부터 UTF-8 텍스트를 읽고 직접 연 파일만 닫습니다.
 *
 * @param source - 읽을 경로 또는 호출자가 계속 소유할 파일 핸들입니다.
 * @throws 파일 열기, 읽기 또는 닫기에 실패하면 Promise가 거부됩니다.
 */
export async function readText(source: string | FileHandle): Promise<string> {
  if (typeof source !== "string") {
    return source.readFile("utf8");
  }

  await using file = await open(source, "r");
  return await file.readFile("utf8");
}
```

`using`과 `await using` 스코프에서는 Promise를 반환할 때 **`return await`를 반드시 유지합니다**.
`return file.readFile("utf8")`로 바꾸면 Promise를 얻는 즉시 블록을 떠나 읽기와 닫기가 겹칠 수 있습니다.
스트림이나 지연 이터레이터는 반환 Promise가 끝난 뒤에도 자원을 씁니다. 소비가 끝날 때까지 스코프를 유지하거나 호출자에게 정리 책임을 넘깁니다.

## 본문과 정리가 모두 실패할 때

자원은 선언의 역순으로 정리됩니다. `using` 또는 `await using` 본문에서 예외가 발생하고 정리도 실패하면 [`SuppressedError`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SuppressedError)가 발생합니다.

- `error`에는 나중에 발생한 정리 오류가, `suppressed`에는 앞선 본문 오류가 들어갑니다.
- 정리가 연속해서 실패하면 직전 `SuppressedError`가 다음 오류의 `suppressed`에 들어갑니다. 보고할 때 두 경로를 모두 따라갑니다.
- 수동 `finally`에서 던진 오류는 앞선 예외를 덮어씁니다. 두 단계의 실패를 별도로 수집해 `AggregateError` 등 호출 계약에 맞는 형태로 전달합니다.

## 병렬 작업과 정리

`Promise.all`은 첫 거부를 전달해도 나머지 작업을 취소하지 않습니다. 자원을 공유하는 작업이 남아 있으면 정리 전에 모두 끝날 때까지 기다립니다.
다음 예제는 모든 작업이 끝난 뒤에 처음 발생한 오류를 호출자에게 전달합니다.

```ts
async function runBatch(tasks: Array<() => Promise<void>>): Promise<void> {
  const pending = tasks.map(async (task) => task());
  try {
    await Promise.all(pending);
  } finally {
    await Promise.allSettled(pending);
  }
}
```

- `async` 콜백을 쓰면 작업 시작 중 동기 예외도 거부로 수집됩니다. 앞서 시작한 작업까지 `finally`에서 기다릴 수 있습니다.
- 독립적인 정리 작업 자체를 병렬로 실행할 때는 `Promise.allSettled` 결과에서 `rejected`인 항목의 `reason`을 모아 전달합니다. 결과를 버리면 정리 실패가 사라집니다.
- 의존 관계가 있으면 순서대로 닫습니다. 예를 들어 파일 쓰기가 끝나고 핸들이 닫힌 뒤에만 임시 디렉터리를 삭제합니다.

## 검증

작업 완료를 지연시켜 완료 전에는 정리되지 않는지 확인합니다. 성공·거부·초기화 실패 각각에서 직접 연 자원은 한 번, 빌린 자원은 0번 닫혀야 합니다.
본문과 정리를 함께 실패시켜 두 오류의 원인과 순서도 확인합니다.

[명시적 자원 관리](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html) · [Node.js 파일 핸들](https://nodejs.org/api/fs.html#class-filehandle) · [`Promise.allSettled`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled)
