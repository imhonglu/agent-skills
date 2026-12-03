# 통합 테스트

파일·DB·HTTP의 저장·조회 계약은 실제 경계로 검증합니다. 그 밖의 원격 의존성만 실패 재현·격리에 필요한 만큼 대체합니다.

## 실제 파일에 저장한 메모 다시 읽기

`mkdtempDisposable`·`await using`을 지원하는 Node.js 환경에서 실행합니다.
입력·기대값을 테스트 표에 두고 실제 파일을 다시 읽습니다. 임시 디렉터리·파일 경로를 사례별로 소유하므로 `concurrent`로 실행할 수 있습니다.

```ts
// save-note.ts
import { writeFile } from "node:fs/promises";

/**
 * 앞뒤 공백을 제거한 메모로 UTF-8 파일을 덮어씁니다.
 *
 * @remarks
 * 파일이 없으면 생성하지만 상위 디렉터리는 만들지 않습니다.
 * 쓰기 실패 시 기존 내용 복구를 보장하지 않습니다.
 *
 * @param filePath - 저장할 파일 경로. 상대 경로는 현재 작업 디렉터리 기준입니다.
 * @param content - 저장할 메모. 공백뿐이면 빈 파일로 저장합니다.
 *
 * @returns 파일 쓰기가 완료되면 이행되는 Promise
 * @throws 파일 쓰기 실패 시 해당 오류로 Promise를 거부합니다.
 */
export function saveNote(filePath: string, content: string): Promise<void> {
  return writeFile(filePath, content.trim(), "utf8");
}
```

```ts
// save-note.integration.test.ts
import { mkdtempDisposable, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { it } from "vitest";

import { saveNote } from "./save-note.ts";

it.concurrent.for([
  {
    name: "메모의 앞뒤 공백을 제거해 다시 읽습니다",
    input: "  다음 회의 안건  \n",
    expected: "다음 회의 안건",
  },
  {
    name: "공백뿐인 메모를 빈 문자열로 저장합니다",
    input: "  \n",
    expected: "",
  },
])("$name", async ({ input, expected }, { expect }) => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "note-store-"));
  const filePath = join(directory.path, "note.txt");

  await saveNote(filePath, input);
  const content = await readFile(filePath, "utf8");

  expect(content).toBe(expected);
});
```

`await using`은 정상 완료·예외 발생 시 모두 임시 디렉터리와 그 내용의 삭제를 기다립니다. 임시 Git 저장소처럼 여러 준비 단계가 필요한 픽스처도 내부에서 `mkdtempDisposable`을 감싼 `AsyncDisposable` 객체로 반환하면 준비 도중 실패해도 자원이 누수되지 않습니다.

### 참고

- [Vitest의 입력별 테스트와 컨텍스트](https://vitest.dev/api/test#test-for)
- [Node.js 임시 디렉터리 정리](https://nodejs.org/api/fs.html#fspromisesmkdtempdisposableprefix-options)

## 수명과 훅 선택

자원을 쓰는 테스트 본문이 수명을 소유합니다. 공통 준비는 아래 수명에 맞는 훅을 쓰고, 사례별 데이터·단언은 테스트에 남깁니다.

| 사용 조건                                                            | 기본 선택                                                                           |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 테스트 본문에서 사용을 마치는 `Disposable`·`AsyncDisposable`         | `using`·`await using` 그대로 사용                                                   |
| 준비 훅에서 만든 자원을 테스트까지 유지하거나 `afterEach`에서도 사용 | 획득 직후 현재 컨텍스트의 `onTestFinished`에 정리 등록                              |
| DOM 제거·보류 Promise 해제처럼 별도의 정리 함수가 필요               | `onTestFinished`에 정리 함수 등록                                                   |
| 모든 사례에 공통으로 필요한 상태 복구                                | `afterEach`                                                                         |
| 모든 사례가 같은 인스턴스를 써야 하고 사례별 상태를 분리할 수 있음   | `beforeAll` + 반환 정리 함수 또는 `afterAll`; 각 사례가 변경할 데이터는 별도로 생성 |

`beforeEach` 안의 `await using`은 준비 훅이 끝날 때 정리되므로 테스트 본문까지 자원을 유지하지 못합니다.

### 준비 훅에서 만든 자원 유지

위 `save-note.ts`의 공통 준비 예제입니다.
테스트 묶음에서 경로 변수를 공유하므로 `concurrent`로 실행하지 않습니다.

```ts
// note-files.integration.test.ts
import { mkdtempDisposable, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { beforeEach, expect, it } from "vitest";

import { saveNote } from "./save-note.ts";

let directoryPath: string;

beforeEach(async ({ onTestFinished }) => {
  const directory = await mkdtempDisposable(join(tmpdir(), "note-files-"));

  // 이후 준비가 실패해도 정리되도록 자원을 얻은 직후 등록합니다.
  onTestFinished(() => directory[Symbol.asyncDispose]());

  directoryPath = directory.path;
});

it.each(["첫 메모", "다음 메모"])("파일에 저장한 %s를 다시 읽습니다", async (content) => {
  const filePath = join(directoryPath, "note.txt");

  await saveNote(filePath, content);
  const savedContent = await readFile(filePath, "utf8");

  expect(savedContent).toBe(content);
});
```

### Vitest `test.extend` Fixture와 `AsyncDisposable` 조합

도메인 테스트 도우미(`<domain>/testing/<helper>.ts`)를 표준 `AsyncDisposable`로 작성하면, 단일 테스트에서는 `await using`으로 바로 쓰고, 여러 테스트가 같은 격리 자원을 반복 사용할 때는 Vitest `test.extend(...)`에 꽂아 전역 가변 변수(`let` + `beforeEach`) 없이 자동 setup/teardown과 병렬 실행(`concurrent`)을 모두 얻을 수 있습니다.

```ts
// notes/testing/create-note-dir.ts — 도구 비종속 표준 AsyncDisposable 도우미
import { mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function createNoteDir(): Promise<{ readonly path: string } & AsyncDisposable> {
  return mkdtempDisposable(join(tmpdir(), "note-store-"));
}
```

```ts
// notes/testing/note-test.ts — Vitest 네이티브 fixture 어댑터 (Builder 문법, 자동 타입 추론)
import { test } from "vitest";

import { createNoteDir } from "./create-note-dir.ts";

export const noteTest = test.extend("noteDir", async ({ onTestFinished }) => {
  const dir = await createNoteDir();
  onTestFinished(() => dir[Symbol.asyncDispose]());

  return dir.path;
});
```

```ts
// notes/save-note.integration.test.ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { saveNote } from "./save-note.ts";
import { noteTest } from "./testing/note-test.ts";

noteTest.concurrent("앞뒤 공백을 제거해 저장한다", async ({ noteDir, expect }) => {
  const filePath = join(noteDir, "memo.txt");

  await saveNote(filePath, "  회의 안건  ");

  expect(await readFile(filePath, "utf8")).toBe("회의 안건");
});
```

참고: [Vitest Test Context와 `test.extend`](https://vitest.dev/guide/test-context#extend-test-context)

### 정리 순서와 완료

1. 테스트 본문의 `using`·`await using`
2. `afterEach`
3. `beforeEach`가 반환한 정리 함수
4. `onTestFinished` — 등록의 역순

모킹은 이를 사용하는 마지막 정리 작업 뒤에 복구합니다.

직접 연 파일·서버는 종료 Promise를 기다린 뒤 자원 회수를 확인합니다.

테스트 타임아웃은 작업을 중단하지 않습니다. 정리 스코프·훅에서 다음 순서를 지킵니다.

1. 취소 가능한 작업은 중단을 요청하고, 테스트가 만든 [보류 Promise](mocking.md#응답-완료-순서-제어)는 단언 실패 시에도 해제합니다.
2. 시작한 모든 작업을 `Promise.allSettled`로 기다린 뒤 자원을 정리합니다. `Promise.all`의 첫 거부만 기다리면 다른 작업이 남을 수 있습니다.
3. 각 거부를 확인하고 예상하지 않은 오류는 정리 후 전파합니다.

예상 거부는 본문에서 계약대로 단언한 오류 또는 테스트가 요청한 취소 사유·취소 계약과 일치하는 종료입니다. `AbortError`라는 이름만으로 무시하지 않습니다. 정리 예제도 완료 대기·자원 회수·거부 보고를 포함합니다.

### 참고

- [TypeScript의 using 스코프](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html#using-declarations-and-explicit-resource-management)
- [Vitest 정리 훅](https://vitest.dev/api/hooks.html#ontestfinished)

## 다른 자원에 적용

시작 비용이 큰 서버·DB 프로세스는 검증 경계·상태 소유자·수명이 같고 사례별 컨텍스트·데이터를 분리할 수 있을 때만 공유합니다. 서로의 변경을 읽거나 지울 수 있으면 인스턴스를 분리하거나 순차 실행합니다.

### DB

- 실제 엔진의 전용 DB·스키마·트랜잭션에서 검증할 마이그레이션·쿼리를 실행합니다. 쿼리 호출 여부 대신 조회 결과·제약 위반·저장 상태를 계약과 대조합니다.
- 공유 테이블에서는 해당 사례의 데이터만 정리합니다. 다른 사례가 사용할 데이터를 전체 삭제하는 공통 정리는 만들지 않습니다.
- 롤백은 같은 트랜잭션의 롤백 가능한 변경에만 적용됩니다. 파일·외부 요청은 별도로 정리합니다.

참고: [LobeHub DB 테스트 예제](https://github.com/lobehub/lobehub/blob/canary/.agents/skills/testing/references/db-model-test.md)

### HTTP 서버

임의 포트로 시작하고 종료 훅을 등록합니다. 계약에 따른 상태 코드·응답을 검증하고, 저장 동작을 다루면 저장 결과도 확인합니다.
서버 준비·요청 완료 Promise를 직접 기다립니다. 별도 작업의 상태만 조회할 수 있으면 조회만 하는 `expect.poll`로 완료 조건을 기다리고, 그 안에서 생성 요청을 반복하지 않습니다.

## 실제 환경과 배포물

로컬 대체로 검증할 수 없는 계약에만 실제 환경을 씁니다. 원격 호출은 허용된 격리 환경·호출 및 비용 한도·정리 조건을 갖춘 경우에만 실행합니다. 조건이 없으면 미검증으로 보고하며 빈 테스트나 무조건 `skip`으로 성공 처리하지 않습니다.

| 대상                    | 확인할 조건                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------- |
| 배포물                  | 저장소·개발 실행 환경이 없는 컴퓨터·컨테이너에서 배포 파일과 선언한 의존성만으로 실행 |
| 네이티브 코드·정적 자산 | 도움말 실행에 그치지 않고 해당 연산·요청 수행                                         |
| 상태·세션이 있는 앱     | 재시작 시 보존·폐기 계약과 종료 뒤 자원 회수                                          |
| 원격 서비스             | 인증·호환성 등 로컬에서 검증할 수 없는 계약, 호출·시간·비용 한도와 정리 조건          |

검증한 리비전·운영체제·아키텍처·외부 조건과 미확인 범위를 보고합니다.
