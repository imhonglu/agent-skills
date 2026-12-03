# 비동기 예제

## 목차

- [HTTP 응답](#http-응답)
- [파일 I/O](#파일-io)

## HTTP 응답

- [외부 입력 예제](type-patterns.md#외부-입력)의 `users/types/user.ts`와 `users/parse-user.ts`를 표시한 경로에 둡니다.
- `fetch`와 `Response.json`, top-level await를 지원하는 독립된 Node.js 프로세스에서 실행합니다.
- 예제 안에서만 전역 `fetch`를 교체해 고정 응답의 파싱과 정규화를 확인합니다. 실제 네트워크는 검사 범위에서 제외합니다.
- 실제 요청에는 `api.example.com`을 대상 주소로 바꿉니다. 요청이 실패했을 때 고정 응답으로 대체하지 않습니다.

````ts
// users/load-user.ts
import { parseUser } from "./parse-user.ts";
import type { User } from "./types/user.ts";

/**
 * API에서 사용자를 조회하고 {@link parseUser}로 응답을 검증합니다.
 *
 * @param id - URL 경로에 인코딩해 넣을 사용자 식별자
 *
 * @returns 검증·정규화된 {@link User}로 이행되는 Promise
 * @throws Error
 * 네트워크·HTTP·응답 파싱·검증 실패 시 Promise를 거부합니다.
 * 원래 오류는 cause에 보존합니다.
 *
 * @example 외부 요청 없이 사용자 응답 처리
 * ```ts
 * import { loadUser } from "./load-user.ts";
 *
 * const originalFetch = globalThis.fetch;
 *
 * try {
 *   globalThis.fetch = () => Promise.resolve(Response.json({ id: " u1 ", name: " 민수 " }));
 *
 *   const user = await loadUser("u1");
 *
 *   console.log(user); // { id: "u1", name: "민수" }
 * } finally {
 *   globalThis.fetch = originalFetch;
 * }
 * ```
 */
export async function loadUser(id: string): Promise<User> {
  try {
    const url = `https://api.example.com/users/${encodeURIComponent(id)}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const value: unknown = await response.json();

    return parseUser(value);
  } catch (cause) {
    throw new Error(`사용자 ${id} 조회 실패`, { cause });
  }
}
````

사용자를 찾지 못한 경우도 정상 결과라면 본문을 파싱하기 전에 해당 HTTP 상태를 구분하고 반환 타입에 반영합니다. 다른 실패까지 `null`이나 빈 사용자로 바꾸지 않습니다.

예제에는 취소, 시간 제한, 재시도 처리가 없습니다. 취소를 지원해야 하면 실제 요청에 `AbortSignal`을 전달하고, 요청 또는 본문 처리 중 어느 단계에서 Promise가 거부되는지 명시합니다.

참고: [Error.cause](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/cause)

## 파일 I/O

- Node.js가 `mkdtempDisposable`과 비동기 정리 심볼을 제공해야 합니다. `await using`과 top-level await는 런타임이나 변환기가 처리해야 합니다. 타입 선언이나 구문 변환만으로 Node.js API를 추가할 수는 없습니다. [Node.js 임시 디렉터리 정리](https://nodejs.org/api/fs.html#fspromisesmkdtempdisposableprefix-options)
- 패키지의 런타임과 빌드 설정에서 실행 명령과 자원 정리 지원 여부를 확인합니다. 예제는 임시 디렉터리에 파일 세 개를 쓰고 스코프가 끝날 때 디렉터리를 삭제합니다.
- 쓰기가 완료돼도 원자적 파일 교체나 저장 장치에 대한 영구 기록은 보장하지 않습니다.

````ts
// combine-files.ts
import { readFile, writeFile } from "node:fs/promises";

/**
 * 두 UTF-8 파일을 줄바꿈 하나로 이어 출력 파일에 씁니다.
 *
 * @remarks
 * - 두 파일을 모두 읽은 뒤 쓰기를 시작합니다. 읽기 실패 시에도 다른 읽기가 끝난 뒤 거부합니다.
 * - 기존 출력 파일은 덮어씁니다.
 * - 쓰기 실패 시 출력 파일이 일부만 기록될 수 있습니다.
 *
 * @param headerPath - 앞에 넣을 파일 경로
 * @param bodyPath - 뒤에 넣을 파일 경로
 * @param outputPath - 결과를 저장할 파일 경로
 *
 * @returns 출력 파일 쓰기가 완료되면 이행되는 Promise
 * @throws 파일 읽기·쓰기 실패 시 해당 오류로 Promise를 거부합니다.
 *
 * @example 임시 파일 결합 후 내용 확인
 * ```ts
 * import { mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
 * import { tmpdir } from "node:os";
 * import { join } from "node:path";
 *
 * import { combineFiles } from "./combine-files.ts";
 *
 * await using directory = await mkdtempDisposable(join(tmpdir(), "combine-files-"));
 * const headerPath = join(directory.path, "header.txt");
 * const bodyPath = join(directory.path, "body.txt");
 * const outputPath = join(directory.path, "output.txt");
 *
 * await writeFile(headerPath, "제목", "utf8");
 * await writeFile(bodyPath, "본문", "utf8");
 *
 * await combineFiles(headerPath, bodyPath, outputPath);
 *
 * const content = await readFile(outputPath, "utf8");
 *
 * console.log(content); // "제목\n본문"
 * ```
 */
export async function combineFiles(
  headerPath: string,
  bodyPath: string,
  outputPath: string,
): Promise<void> {
  const reads = [readFile(headerPath, "utf8"), readFile(bodyPath, "utf8")] as const;

  try {
    const [header, body] = await Promise.all(reads);

    await writeFile(outputPath, `${header}\n${body}`, "utf8");
  } finally {
    // 읽기 하나가 실패해도 호출자가 정리하기 전에 나머지 읽기를 마칩니다.
    await Promise.allSettled(reads);
  }
}
````

`Promise.all`은 시작한 작업을 취소하거나 동시 실행 수를 제한하지 않습니다. 예제는 `finally`에서 남은 읽기를 기다립니다.

참고: [Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all)
