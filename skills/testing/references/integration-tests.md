# 통합 테스트

## 목차

- [실제 파일에 저장한 메모 다시 읽기](#실제-파일에-저장한-메모-다시-읽기)
- [수명과 훅 선택](#수명과-훅-선택)
  - [Vitest 픽스처와 AsyncDisposable 조합](#vitest-testextend-픽스처와-asyncdisposable-조합)
  - [파일·워커 스코프 픽스처와 템플릿 복사](#파일워커-스코프-픽스처와-템플릿-복사)
  - [기존 스위트의 준비 훅](#기존-스위트의-준비-훅)
  - [정리 순서와 완료](#정리-순서와-완료)
- [다른 자원에 적용](#다른-자원에-적용)
  - [DB](#db)
  - [HTTP 서버](#http-서버)
- [실행 성능 최적화와 서브프로세스 검증](#실행-성능-최적화와-서브프로세스-검증)
  - [병목 계측과 pool·isolate 선택](#병목-계측과-poolisolate-선택)
  - [실제 서브프로세스·시그널 타임아웃 검증](#실제-서브프로세스시그널-타임아웃-검증)
- [실제 환경과 배포물](#실제-환경과-배포물)

파일이나 DB에 저장한 값은 실제로 다시 읽고, HTTP 계약은 서버에 요청해 확인합니다. 검증 범위 밖의 원격 의존성만 실패 재현이나 상태 격리에 필요한 만큼 대체합니다.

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

`await using`은 정상 완료·예외 발생 시 모두 임시 디렉터리와 그 내용의 삭제를 기다립니다. 임시 Git 저장소처럼 준비 단계가 여러 개라면 도우미가 준비 도중 실패할 때도 이미 얻은 자원을 정리해야 합니다. 준비가 끝나면 호출자가 정리할 수 있도록 `AsyncDisposable`을 반환합니다.

### 참고

- [Vitest의 입력별 테스트와 컨텍스트](https://vitest.dev/api/test#test-for)
- [Node.js 임시 디렉터리 정리](https://nodejs.org/api/fs.html#fspromisesmkdtempdisposableprefix-options)

## 수명과 훅 선택

자원을 한 번 쓰면 본문에서 정리하고, 여러 사례에서 같은 준비를 반복하면 사례별 픽스처로 분리합니다. 입력과 단언은 각 테스트에 남깁니다.

`fixtures/` 하위의 정적 입력과 보조 파일은 테스트·평가 스위트 자동 탐색에서 제외하고, 재귀 탐색으로 찾은 스위트는 탐색 루트 기준 상대 경로로 정렬해 실행 순서를 일정하게 유지합니다.

| 사용 조건                                                         | 기본 선택                                                                          |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 본문에서 사용을 마치는 자원                                       | `Disposable`은 `using`, `AsyncDisposable`은 `await using`                          |
| 여러 사례에서 반복하는 자원 준비                                  | Vitest 5 Builder `test.extend`와 `AsyncDisposable`을 조합해 사례마다 생성하고 정리 |
| 기존 준비 훅에서 얻은 자원을 테스트나 `afterEach`에서 사용        | 획득 직후 현재 컨텍스트의 `onTestFinished`에 정리 등록                             |
| DOM 제거 또는 보류 Promise 해제                                   | 해당 사례의 `onTestFinished`에 정리 함수 등록                                      |
| 모든 사례에 필요한 상태 복구                                      | `afterEach`                                                                        |
| 모든 사례가 같은 인스턴스를 써야 하고 데이터는 사례별로 격리 가능 | `beforeAll`에서 인스턴스를 만들고 반환한 정리 함수나 `afterAll`에서 해제           |

### Vitest `test.extend` 픽스처와 `AsyncDisposable` 조합

첫 층은 임시 디렉터리를 만들고 정리하는 도메인 도우미입니다. `<domain>/testing/<helper>.ts`에 두면 단일 테스트에서도 `await using`으로 쓸 수 있습니다.
두 번째 층은 도우미를 감싼 Vitest 5 Builder 픽스처입니다. 테스트마다 새 디렉터리를 만들고 획득 직후 정리를 등록하므로, 병렬로 실행해도 서로의 파일에 접근하지 않습니다.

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
// notes/testing/note-test.ts — Vitest 네이티브 픽스처 어댑터 (Builder 문법, 자동 타입 추론)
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

[Vitest Test Context와 `test.extend`](https://vitest.dev/guide/test-context#extend-test-context)

### 파일·워커 스코프 픽스처와 템플릿 복사

사례 스코프에서는 컨텍스트의 `onTestFinished`나 픽스처 콜백의 두 번째 인자 `{ onCleanup }`으로 정리를 등록할 수 있습니다. `scope: "file"`이나 `scope: "worker"`에서는 해당 파일이나 워커의 수명이 끝날 때 정리하도록 `{ onCleanup }`을 사용합니다.

Git 저장소 초기화나 DB 시드처럼 준비 비용이 큰 불변 자원은 `scope: "file"`로 파일당 한 번만 만들고, 각 사례는 `fs.cp` 등으로 독립 사본을 받아 `describe.concurrent`와 로컬 `{ expect }`로 병렬 실행합니다.

```ts
// repo/testing/repo-test.ts
import { cp, mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { test } from "vitest";

import { createTemplateRepo } from "./create-template-repo.ts";

export const repoTest = test
  .extend("templatePath", { scope: "file" }, async ({}, { onCleanup }) => {
    const template = await createTemplateRepo();
    onCleanup(() => template[Symbol.asyncDispose]());

    return template.path;
  })
  .extend("repoPath", async ({ templatePath }, { onCleanup }) => {
    const dir = await mkdtempDisposable(join(tmpdir(), "repo-case-"));
    onCleanup(() => dir[Symbol.asyncDispose]());
    await cp(templatePath, dir.path, { recursive: true });

    return dir.path;
  });
```

`scope: "worker"`는 같은 워커 프로세스의 여러 파일이 공유하지만 `isolate: false` 환경에서만 파일 간 재사용 효과가 나며, VM 풀에서는 파일 스코프와 유사하게 동작합니다. [Vitest 테스트 컨텍스트와 스코프](https://vitest.dev/guide/test-context)

### 기존 스위트의 준비 훅

기존 스위트의 `beforeEach`를 유지해야 하거나 Builder를 쓸 수 없는 구버전 환경에서 선택하는 대안입니다.
아래 예제는 `let directoryPath`를 공유하므로 순차 실행합니다. 훅 안에서 `await using`을 쓰면 본문 실행 전에 자원이 정리됩니다. 본문까지 유지하려면 획득 직후 `onTestFinished`에 정리를 등록합니다.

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

본문에서 단언한 오류나 테스트가 요청한 취소 계약에 해당하는 거부만 예상된 결과로 처리합니다. `AbortError`라는 이름만으로는 취소 사유를 확인할 수 없습니다.

### 참고

- [TypeScript의 using 스코프](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html#using-declarations-and-explicit-resource-management)
- [Vitest 정리 훅](https://vitest.dev/api/hooks.html#ontestfinished)

## 다른 자원에 적용

시작 비용이 큰 서버나 DB는 검증 범위와 상태 소유자, 자원 수명이 같을 때만 공유를 고려합니다. 사례마다 컨텍스트와 데이터를 분리하고, 서로의 변경을 읽거나 지울 수 있으면 인스턴스를 분리하거나 순차 실행합니다.

### DB

- 실제 엔진에 테스트 전용 DB나 스키마를 마련하거나 트랜잭션으로 사례를 격리합니다. 마이그레이션이나 쿼리를 실행한 뒤 조회한 값, 제약 위반 오류, 저장된 상태를 계약과 대조합니다.
- 공유 테이블에서는 해당 사례의 데이터만 정리합니다. 다른 사례가 사용할 데이터를 전체 삭제하는 공통 정리는 만들지 않습니다.
- 롤백은 같은 트랜잭션의 롤백 가능한 변경에만 적용됩니다. 파일·외부 요청은 별도로 정리합니다.

[LobeHub DB 테스트 예제](https://github.com/lobehub/lobehub/blob/canary/.agents/skills/testing/references/db-model-test.md)

### HTTP 서버

임의 포트로 시작하고 종료 훅을 등록합니다. 계약에 따른 상태 코드·응답을 검증하고, 저장 동작을 다루면 저장 결과도 확인합니다.
서버 준비·요청 완료 Promise를 직접 기다립니다. 별도 작업의 상태만 조회할 수 있으면 조회만 하는 `expect.poll`로 완료 조건을 기다리고, 그 안에서 생성 요청을 반복하지 않습니다.

## 실행 성능 최적화와 서브프로세스 검증

### 병목 계측과 pool·isolate 선택

러너 설정을 바꾸기 전에 실행 단계별 소요 시간(`transform`, `import`, `tests`, `worker`)과 `vitest doctor`로 병목을 먼저 계측합니다. 대부분은 러너 오버헤드보다 테스트 본문의 긴 대기, 반복 서브프로세스 생성, 순차 I/O를 줄일 때 가장 크게 단축됩니다.

| 선택 항목           | 트레이드오프와 적용 기준                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pool: "forks"`     | 기본값. 자식 프로세스, 시그널, 작업 디렉터리 변경, 네이티브 애드온 환경에서 안전함                                                                             |
| `pool: "threads"`   | 순수 Node JS 계산 위주에서 유리하나 자식 프로세스 생성과 시그널 경합에 취약할 수 있음                                                                          |
| `pool: "vmThreads"` | 브라우저/DOM 환경 초기화 비용을 줄이는 용도이며 순수 Node 스위트에서는 이득이 작음                                                                             |
| `isolate: false`    | 모듈 전역 상태와 환경 변수가 완전히 격리되고 `--sequence.shuffle.files`를 반복 통과하며 실측 이득이 클 때만 채택. 이득이 미미하면 기본값(`isolate: true`) 유지 |

[Vitest 성능 개선 가이드](https://vitest.dev/guide/improving-performance)

### 실제 서브프로세스·시그널 타임아웃 검증

실제 자식 프로세스의 시그널(`SIGTERM` 후 `SIGKILL` 승격)이나 스트리밍 유휴 타임아웃은 `vi.useFakeTimers()`로 대체하지 않습니다. 부모 프로세스의 가짜 시계는 자식 프로세스에 전달되지 않으며 프로세스 기동 지연과 경합합니다.

- 종료 유예 시간(`killGraceMs` 등)처럼 운영에서도 의미 있는 타이밍 옵션은 주입 가능하게 설계하고 기본값은 TSDoc으로 명시합니다.
- 테스트 타이머는 CI의 프로세스 기동 지터를 견딜 수 있는 비례 간격(예: 유휴 250ms, 유예 180ms)으로 설정하고 `describe.concurrent`와 로컬 `{ expect }`로 병렬 실행해 검증 계약을 유지하면서 전체 대기 시간을 줄입니다.

## 실제 환경과 배포물

로컬 대체로 검증할 수 없는 계약에만 실제 환경을 씁니다. 원격 호출은 허용된 격리 환경에서 한도와 정리 조건을 확인한 뒤 실행합니다. 조건을 충족할 수 없으면 해당 계약의 검증을 멈추고 미검증으로 보고합니다.

| 대상                    | 확인할 조건                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| 배포물                  | 저장소·개발 실행 환경이 없는 컴퓨터·컨테이너에서 배포 파일과 선언한 의존성만으로 실행                  |
| 네이티브 코드·정적 자산 | 도움말 실행에 그치지 않고 해당 연산·요청 수행                                                          |
| 상태·세션이 있는 앱     | 재시작 시 보존·폐기 계약과 종료 뒤 자원 회수                                                           |
| 원격 서비스             | 인증이나 호환성 등 로컬에서 확인할 수 없는 계약. 실행 전 호출 횟수와 시간, 비용 한도 및 정리 조건 확인 |

실행한 환경은 리비전, 운영체제, 아키텍처로 식별합니다. 원격 서비스의 접근 조건과 그 제약으로 확인하지 못한 계약도 적습니다.
