/**
 * 모델 실행이나 채점 없이 기록된 Codex CLI 실행 결과를 집계합니다.
 * Node.js 22.18+ / 24+ 내장 타입 제거(type stripping)로 외부 의존성 없이 실행됩니다.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import process from "node:process";

const TOOL_TYPES = new Set([
  "command_execution",
  "file_change",
  "mcp_tool_call",
  "web_search",
  "collab_tool_call",
]);

const USAGE_FIELDS = ["input_tokens", "cached_input_tokens", "output_tokens"] as const;

type UsageField = (typeof USAGE_FIELDS)[number];
type UsageSummary = Record<UsageField, number>;

interface RatesPerMillion {
  readonly input: number;
  readonly cached_input: number;
  readonly output: number;
}

interface ManifestRun {
  readonly id: string;
  readonly variant: string;
  readonly case: string;
  readonly path: string;
}

interface EvaluationManifest {
  readonly rates_per_million: RatesPerMillion | null;
  readonly runs: readonly ManifestRun[];
}

interface RunSummary {
  readonly id: string;
  readonly variant: string;
  readonly case: string;
  readonly measurement_complete: boolean;
  readonly exit_code: number | null;
  readonly timeout: boolean;
  readonly elapsed_seconds: number;
  readonly tool_calls: number;
  readonly observed_usage: UsageSummary;
  readonly cache_write_input_tokens: number;
  readonly total_tokens: number | null;
  readonly api_equivalent_usd: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${field} must be a non-empty string`);
  }

  return value;
}

function assertNonnegative(value: unknown, field: string, integer = false): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${field} must be a nonnegative number`);
  }

  if (integer && !Number.isInteger(value)) {
    throw new Error(`Invalid ${field}: ${String(value)}`);
  }

  return value;
}

function parseRates(value: unknown): RatesPerMillion | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (!isRecord(value)) {
    throw new Error("rates_per_million must be an object or null");
  }

  return {
    input: assertNonnegative(value.input, "input"),
    cached_input: assertNonnegative(value.cached_input, "cached_input"),
    output: assertNonnegative(value.output, "output"),
  };
}

function parseManifest(raw: unknown): EvaluationManifest {
  if (!isRecord(raw)) {
    throw new Error("Manifest must be a JSON object");
  }

  if (!Array.isArray(raw.runs)) {
    throw new Error("Manifest must contain a runs array");
  }

  const runs: ManifestRun[] = raw.runs.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`runs[${String(index)}] must be an object`);
    }

    return {
      id: assertString(entry.id, `runs[${String(index)}].id`),
      variant: assertString(entry.variant, `runs[${String(index)}].variant`),
      case: assertString(entry.case, `runs[${String(index)}].case`),
      path: assertString(entry.path, `runs[${String(index)}].path`),
    };
  });

  return {
    rates_per_million: parseRates(raw.rates_per_million),
    runs,
  };
}

function summarizeRun(
  run: ManifestRun,
  baseDir: string,
  rates: RatesPerMillion | null,
): RunSummary {
  const directory = resolve(baseDir, run.path);
  const rawResult: unknown = JSON.parse(readFileSync(resolve(directory, "result.json"), "utf8"));

  if (!isRecord(rawResult)) {
    throw new Error(`result.json must be an object: ${run.id}`);
  }

  const usage: UsageSummary = {
    input_tokens: 0,
    cached_input_tokens: 0,
    output_tokens: 0,
  };
  const tools = new Set<string>();
  let completed = 0;
  let started = 0;
  let failed = false;
  let missingUsage = false;
  let cacheWrites = 0;

  const lines = readFileSync(resolve(directory, "events.jsonl"), "utf8").split(/\r?\n/u);

  for (const [index, line] of lines.entries()) {
    if (line.trim().length === 0) {
      continue;
    }

    const lineNumber = index + 1;
    const event: unknown = JSON.parse(line);

    if (!isRecord(event)) {
      throw new Error(`Event ${String(lineNumber)} must be an object`);
    }

    const kind = event.type;

    if (kind === "turn.started") {
      started += 1;
    } else if (kind === "turn.failed") {
      failed = true;
    } else if (kind === "turn.completed") {
      completed += 1;
      const current = isRecord(event.usage) ? event.usage : {};

      if (!USAGE_FIELDS.every((field) => field in current)) {
        missingUsage = true;
        continue;
      }

      const inputTokens = assertNonnegative(current.input_tokens, "input_tokens", true);
      const cachedInputTokens = assertNonnegative(
        current.cached_input_tokens,
        "cached_input_tokens",
        true,
      );
      const outputTokens = assertNonnegative(current.output_tokens, "output_tokens", true);

      if (cachedInputTokens > inputTokens) {
        throw new Error("cached_input_tokens exceeds input_tokens");
      }

      usage.input_tokens += inputTokens;
      usage.cached_input_tokens += cachedInputTokens;
      usage.output_tokens += outputTokens;

      const cacheWriteRaw = current.cache_write_input_tokens ?? 0;
      cacheWrites += assertNonnegative(cacheWriteRaw, "cache_write_input_tokens", true);
    } else if (kind === "item.completed" && isRecord(event.item)) {
      const itemType = event.item.type;

      if (typeof itemType === "string" && TOOL_TYPES.has(itemType)) {
        const itemId =
          typeof event.item.id === "string" || typeof event.item.id === "number"
            ? String(event.item.id)
            : String(lineNumber);

        tools.add(`${String(started)}:${itemId}:${itemType}`);
      }
    }
  }

  const elapsed = assertNonnegative(rawResult.elapsed_seconds, "elapsed_seconds");
  const exitCode = rawResult.exit_code;

  if (exitCode !== null && (typeof exitCode !== "number" || !Number.isInteger(exitCode))) {
    throw new Error("exit_code must be an integer or null");
  }

  if (typeof rawResult.timeout !== "boolean") {
    throw new Error("timeout must be a boolean");
  }

  const complete =
    exitCode === 0 &&
    !rawResult.timeout &&
    !failed &&
    completed > 0 &&
    started <= completed &&
    !missingUsage;

  const cost =
    complete && rates !== null && cacheWrites === 0
      ? ((usage.input_tokens - usage.cached_input_tokens) * rates.input +
          usage.cached_input_tokens * rates.cached_input +
          usage.output_tokens * rates.output) /
        1_000_000
      : null;

  return {
    id: run.id,
    variant: run.variant,
    case: run.case,
    measurement_complete: complete,
    exit_code: exitCode,
    timeout: rawResult.timeout,
    elapsed_seconds: elapsed,
    tool_calls: tools.size,
    observed_usage: usage,
    cache_write_input_tokens: cacheWrites,
    total_tokens: complete ? usage.input_tokens + usage.output_tokens : null,
    api_equivalent_usd: cost,
  };
}

function main(argv: readonly string[]): number {
  const manifestArg = argv[0];

  if (manifestArg === undefined || manifestArg === "-h" || manifestArg === "--help") {
    const usageText = "Usage: node scripts/summarize-evaluation.mts <manifest.json>\n";

    if (manifestArg === undefined) {
      process.stderr.write(usageText);

      return 1;
    }

    process.stdout.write(usageText);

    return 0;
  }

  try {
    const manifestPath = resolve(manifestArg);
    const rawManifest: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
    const manifest = parseManifest(rawManifest);
    const seenIds = new Set<string>();
    const rows: RunSummary[] = [];

    for (const run of manifest.runs) {
      if (seenIds.has(run.id)) {
        throw new Error(`Duplicate run id: ${run.id}`);
      }

      seenIds.add(run.id);
      rows.push(summarizeRun(run, dirname(manifestPath), manifest.rates_per_million));
    }

    process.stdout.write(
      `${JSON.stringify({ rates_per_million: manifest.rates_per_million, runs: rows }, null, 2)}\n`,
    );

    return 0;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Evaluation summary failed: ${message}\n`);

    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
