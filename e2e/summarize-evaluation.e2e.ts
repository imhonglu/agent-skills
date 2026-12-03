import { spawnSync } from "node:child_process";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";

import { test as base, describe, expect } from "vitest";

const SCRIPT_PATH = resolve(
  import.meta.dirname,
  "..",
  "skills",
  "skill-eval",
  "scripts",
  "summarize-evaluation.ts",
);

interface CliRunResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

async function writeFixture(
  workDir: string,
  relativePath: string,
  content: string,
): Promise<string> {
  const target = join(workDir, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");

  return target;
}

const test = base.extend("workDir", async ({ onTestFinished }) => {
  const dir = await mkdtempDisposable(join(tmpdir(), "agent-skills-eval-e2e-"));
  onTestFinished(() => dir[Symbol.asyncDispose]());

  return dir.path;
});

function runSummarize(args: readonly string[], cwd?: string): CliRunResult {
  const result = spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });

  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

describe("summarize-evaluation.ts CLI", () => {
  test("--help는 사용법을 출력하고 0으로 종료하며, 인자 누락 시 1로 종료한다", () => {
    const helpResult = runSummarize(["--help"]);
    const missingArgResult = runSummarize([]);

    expect(helpResult.status).toBe(0);
    expect(helpResult.stdout).toContain("Usage: node scripts/summarize-evaluation.ts");
    expect(missingArgResult.status).toBe(1);
    expect(missingArgResult.stderr).toContain("Usage: node scripts/summarize-evaluation.ts");
  });

  test("완료된 실행의 도구 호출·토큰·API 환산 비용을 집계한다", async ({ workDir }) => {
    const manifestPath = await writeFixture(
      workDir,
      "manifest.json",
      JSON.stringify({
        rates_per_million: { input: 10, cached_input: 1, output: 50 },
        runs: [{ id: "r1", variant: "after", case: "c1", path: "runs/case-1" }],
      }),
    );
    await writeFixture(
      workDir,
      "runs/case-1/result.json",
      JSON.stringify({ elapsed_seconds: 1.5, exit_code: 0, timeout: false }),
    );
    await writeFixture(
      workDir,
      "runs/case-1/events.jsonl",
      [
        JSON.stringify({ type: "turn.started" }),
        JSON.stringify({ type: "item.completed", item: { id: "t1", type: "command_execution" } }),
        JSON.stringify({ type: "item.completed", item: { id: "t1", type: "command_execution" } }),
        JSON.stringify({ type: "item.completed", item: { id: "t2", type: "file_change" } }),
        JSON.stringify({
          type: "turn.completed",
          usage: { input_tokens: 1000, cached_input_tokens: 200, output_tokens: 500 },
        }),
      ].join("\n"),
    );

    const result = runSummarize([manifestPath]);

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      rates_per_million: { input: 10, cached_input: 1, output: 50 },
      runs: [
        {
          id: "r1",
          variant: "after",
          case: "c1",
          measurement_complete: true,
          exit_code: 0,
          timeout: false,
          elapsed_seconds: 1.5,
          tool_calls: 2,
          observed_usage: {
            input_tokens: 1000,
            cached_input_tokens: 200,
            output_tokens: 500,
          },
          cache_write_input_tokens: 0,
          total_tokens: 1500,
          api_equivalent_usd: (800 * 10 + 200 * 1 + 500 * 50) / 1_000_000,
        },
      ],
    });
  });

  test("실패·타임아웃·캐시 쓰기 포함 실행은 미완료 또는 null 비용으로 보고한다", async ({
    workDir,
  }) => {
    const manifestPath = await writeFixture(
      workDir,
      "manifest.json",
      JSON.stringify({
        rates_per_million: { input: 10, cached_input: 1, output: 50 },
        runs: [
          { id: "r-timeout", variant: "before", case: "c1", path: "runs/timeout" },
          { id: "r-cache-write", variant: "after", case: "c1", path: "runs/cache-write" },
        ],
      }),
    );
    await writeFixture(
      workDir,
      "runs/timeout/result.json",
      JSON.stringify({ elapsed_seconds: 30, exit_code: null, timeout: true }),
    );
    await writeFixture(
      workDir,
      "runs/timeout/events.jsonl",
      [
        JSON.stringify({ type: "turn.started" }),
        JSON.stringify({
          type: "turn.completed",
          usage: { input_tokens: 100, cached_input_tokens: 0, output_tokens: 50 },
        }),
      ].join("\n"),
    );
    await writeFixture(
      workDir,
      "runs/cache-write/result.json",
      JSON.stringify({ elapsed_seconds: 2, exit_code: 0, timeout: false }),
    );
    await writeFixture(
      workDir,
      "runs/cache-write/events.jsonl",
      [
        JSON.stringify({ type: "turn.started" }),
        JSON.stringify({
          type: "turn.completed",
          usage: {
            input_tokens: 100,
            cached_input_tokens: 0,
            output_tokens: 50,
            cache_write_input_tokens: 20,
          },
        }),
      ].join("\n"),
    );

    const result = runSummarize([manifestPath]);

    expect(result.status).toBe(0);
    const parsed: {
      runs: readonly {
        id: string;
        measurement_complete: boolean;
        total_tokens: number | null;
        api_equivalent_usd: number | null;
        cache_write_input_tokens: number;
      }[];
    } = JSON.parse(result.stdout);

    expect(parsed.runs).toEqual([
      expect.objectContaining({
        id: "r-timeout",
        measurement_complete: false,
        total_tokens: null,
        api_equivalent_usd: null,
      }),
      expect.objectContaining({
        id: "r-cache-write",
        measurement_complete: true,
        total_tokens: 150,
        cache_write_input_tokens: 20,
        api_equivalent_usd: null,
      }),
    ]);
  });

  test("중복 run id나 cached_input_tokens 초과 등 잘못된 입력은 1로 종료한다", async ({
    workDir,
  }) => {
    const duplicateManifest = await writeFixture(
      workDir,
      "duplicate.json",
      JSON.stringify({
        rates_per_million: null,
        runs: [
          { id: "dup", variant: "before", case: "c1", path: "runs/a" },
          { id: "dup", variant: "after", case: "c1", path: "runs/a" },
        ],
      }),
    );
    await writeFixture(
      workDir,
      "runs/a/result.json",
      JSON.stringify({ elapsed_seconds: 1, exit_code: 0, timeout: false }),
    );
    await writeFixture(
      workDir,
      "runs/a/events.jsonl",
      JSON.stringify({
        type: "turn.completed",
        usage: { input_tokens: 10, cached_input_tokens: 0, output_tokens: 5 },
      }),
    );

    const invalidTokensManifest = await writeFixture(
      workDir,
      "invalid-tokens.json",
      JSON.stringify({
        rates_per_million: null,
        runs: [{ id: "bad", variant: "before", case: "c1", path: "runs/bad" }],
      }),
    );
    await writeFixture(
      workDir,
      "runs/bad/result.json",
      JSON.stringify({ elapsed_seconds: 1, exit_code: 0, timeout: false }),
    );
    await writeFixture(
      workDir,
      "runs/bad/events.jsonl",
      JSON.stringify({
        type: "turn.completed",
        usage: { input_tokens: 10, cached_input_tokens: 20, output_tokens: 5 },
      }),
    );

    const dupResult = runSummarize([duplicateManifest]);
    const badResult = runSummarize([invalidTokensManifest]);

    expect(dupResult.status).toBe(1);
    expect(dupResult.stderr).toContain("Duplicate run id: dup");
    expect(badResult.status).toBe(1);
    expect(badResult.stderr).toContain("cached_input_tokens exceeds input_tokens");
  });
});
