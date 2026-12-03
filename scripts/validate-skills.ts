import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import process from "node:process";

const repoRoot = resolve(import.meta.dirname, "..");
const skillsDir = join(repoRoot, "skills");
const LEGACY_SKILL_NAMES = [
  "config-authoring",
  "project-structure",
  "documentation",
  "simple-korean",
  "skill-improvement",
] as const;
const errors: string[] = [];

function walkFiles(dir: string): string[] {
  const results: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }

  return results;
}

function parseFrontmatter(content: string): string | null {
  const match = /^---\n([\s\S]*?)\n---\n/u.exec(content);

  return match?.[1] ?? null;
}

function stripFencedCodeBlocks(markdown: string): string {
  return markdown.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1[ \t]*$/gmu, "");
}

function runSummarizeSmokeTest(): void {
  const scriptPath = join(skillsDir, "skill-eval", "scripts", "summarize-evaluation.mts");

  if (!existsSync(scriptPath)) {
    errors.push("skills/skill-eval/scripts/summarize-evaluation.mts 파일이 없습니다.");

    return;
  }

  const tempDir = mkdtempSync(join(tmpdir(), "agent-skills-smoke-"));

  try {
    const runDir = join(tempDir, "runs", "case-1");
    writeFileSync(
      join(tempDir, "manifest.json"),
      JSON.stringify({
        rates_per_million: { input: 10, cached_input: 1, output: 50 },
        runs: [{ id: "r1", variant: "after", case: "c1", path: "runs/case-1" }],
      }),
    );
    mkdirSync(runDir, { recursive: true });
    writeFileSync(
      join(runDir, "result.json"),
      JSON.stringify({ elapsed_seconds: 1.5, exit_code: 0, timeout: false }),
    );
    writeFileSync(
      join(runDir, "events.jsonl"),
      [
        JSON.stringify({ type: "turn.started" }),
        JSON.stringify({ type: "item.completed", item: { id: "t1", type: "command_execution" } }),
        JSON.stringify({
          type: "turn.completed",
          usage: { input_tokens: 1000, cached_input_tokens: 200, output_tokens: 500 },
        }),
      ].join("\n"),
    );

    const output = execFileSync(process.execPath, [scriptPath, join(tempDir, "manifest.json")], {
      encoding: "utf8",
    });
    const parsed: unknown = JSON.parse(output);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("runs" in parsed) ||
      !Array.isArray(parsed.runs) ||
      parsed.runs.length !== 1 ||
      parsed.runs[0]?.measurement_complete !== true ||
      parsed.runs[0]?.total_tokens !== 1500 ||
      parsed.runs[0]?.tool_calls !== 1
    ) {
      errors.push(`summarize-evaluation.mts 스모크 출력 불일치: ${output}`);
    }
  } catch (error: unknown) {
    errors.push(
      `summarize-evaluation.mts 스모크 실행 실패: ${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) {
  process.stderr.write("skills/ 디렉터리를 찾을 수 없습니다.\n");
  process.exit(1);
}

const skillEntries = readdirSync(skillsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

if (skillEntries.length === 0) {
  errors.push("skills/ 아래에 스킬 디렉터리가 없습니다.");
}

for (const skillName of skillEntries) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(skillName)) {
    errors.push(`skills/${skillName}: 디렉터리 이름은 kebab-case여야 합니다.`);
  }

  const skillDir = join(skillsDir, skillName);
  const skillFile = join(skillDir, "SKILL.md");

  if (!existsSync(skillFile)) {
    errors.push(`skills/${skillName}: SKILL.md 파일이 없습니다.`);
    continue;
  }

  const content = readFileSync(skillFile, "utf8");
  const frontmatter = parseFrontmatter(content);

  if (frontmatter === null) {
    errors.push(`skills/${skillName}/SKILL.md: YAML frontmatter가 없거나 형식이 올바르지 않습니다.`);
  } else {
    const nameMatch = /^name:\s*(.+)$/mu.exec(frontmatter);
    const descMatch = /^description:\s*(.+)$/mu.exec(frontmatter);
    const parsedName = nameMatch?.[1]?.trim().replace(/^["']|["']$/gu, "");
    const parsedDesc = descMatch?.[1]?.trim();

    if (parsedName !== skillName) {
      errors.push(
        `skills/${skillName}/SKILL.md: frontmatter name("${parsedName ?? ""}")이 디렉터리 이름과 다릅니다.`,
      );
    }

    if (parsedDesc === undefined || parsedDesc.length === 0) {
      errors.push(`skills/${skillName}/SKILL.md: frontmatter description이 비어 있습니다.`);
    }

    if (/^\s*internal:\s*true\b/mu.test(frontmatter)) {
      errors.push(
        `skills/${skillName}/SKILL.md: 공개 배포 저장소에서는 metadata.internal: true를 제거해야 합니다.`,
      );
    }
  }

  for (const file of walkFiles(skillDir)) {
    const relPath = relative(repoRoot, file);

    if (file.includes("/scripts/") && !file.endsWith(".mts")) {
      errors.push(
        `${relPath}: 배포용 스킬 스크립트는 ESM/CJS 중립 실행을 위해 .mts 확장자를 사용하세요.`,
      );
    }

    if (!file.endsWith(".md")) {
      continue;
    }

    const raw = readFileSync(file, "utf8");

    if (raw.includes("\r\n")) {
      errors.push(`${relPath}: CRLF 줄바꿈 대신 LF를 사용하세요.`);
    }

    const stripped = stripFencedCodeBlocks(raw);

    for (const legacy of LEGACY_SKILL_NAMES) {
      const legacyPattern = new RegExp(`\`${legacy}\``, "u");

      if (legacyPattern.test(stripped)) {
        errors.push(`${relPath}: 개명된 이전 스킬 이름(\`${legacy}\`) 참조가 남아 있습니다.`);
      }
    }

    for (const match of stripped.matchAll(/\[[^\]]+\]\(([^)#\s]+)(?:#[^)]*)?\)/gu)) {
      const href = match[1];

      if (href === undefined || /^(?:https?:|mailto:|#)/iu.test(href)) {
        continue;
      }

      const target = resolve(dirname(file), href);

      if (!existsSync(target)) {
        errors.push(`${relPath}: 깨진 상대 링크 (${href})`);
      }
    }
  }
}

runSummarizeSmokeTest();

if (errors.length > 0) {
  process.stderr.write("스킬 검증에 실패했습니다:\n");
  for (const error of errors) {
    process.stderr.write(`- ${error}\n`);
  }
  process.exit(1);
}

process.stdout.write(`검증 완료: ${String(skillEntries.length)}개 스킬 (${skillEntries.join(", ")})\n`);
