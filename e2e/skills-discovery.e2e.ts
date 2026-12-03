import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import process from "node:process";

import { test as base, describe, expect } from "vitest";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const SKILLS_DIR = join(REPO_ROOT, "skills");
const SKILLS_BIN = join(REPO_ROOT, "node_modules", ".bin", "skills");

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

const test = base.extend("consumerDir", async ({ onTestFinished }) => {
  const dir = await mkdtempDisposable(join(tmpdir(), "agent-skills-consumer-"));
  onTestFinished(() => dir[Symbol.asyncDispose]());

  return dir.path;
});

describe("skills CLI 배포 E2E", () => {
  test("skills add . --list가 skills/ 아래 모든 스킬을 탐색한다", () => {
    const expectedSkills = readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    const result = spawnSync(SKILLS_BIN, ["add", REPO_ROOT, "--list"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });

    expect(result.status).toBe(0);
    const output = `${result.stdout}\n${result.stderr}`;

    for (const skillName of expectedSkills) {
      expect(output).toContain(skillName);
    }
  });

  test("소비자 저장소에 설치 시 테스트 파일 없이 순수 배포 파일만 복사되고 .ts 스크립트가 실행된다", async ({
    consumerDir,
  }) => {
    await writeFile(
      join(consumerDir, "package.json"),
      JSON.stringify({ name: "consumer", private: true, type: "module" }),
      "utf8",
    );

    const installResult = spawnSync(SKILLS_BIN, ["add", REPO_ROOT, "-a", "universal", "-y"], {
      cwd: consumerDir,
      encoding: "utf8",
    });

    expect(installResult.status).toBe(0);

    const installedRoot = join(consumerDir, ".agents", "skills");
    const installedFiles = walkFiles(installedRoot).map((file) =>
      relative(installedRoot, file).replaceAll("\\", "/"),
    );

    expect(installedFiles.some((file) => /\.(?:test|spec|e2e)\./u.test(file))).toBe(false);
    expect(installedFiles.some((file) => file.endsWith(".mts"))).toBe(false);

    const installedScript = join(installedRoot, "skill-eval", "scripts", "summarize-evaluation.ts");
    expect(existsSync(installedScript)).toBe(true);

    const scriptRun = spawnSync(process.execPath, [installedScript, "--help"], {
      cwd: consumerDir,
      encoding: "utf8",
    });

    expect(scriptRun.status).toBe(0);
    expect(scriptRun.stdout).toContain("Usage: node scripts/summarize-evaluation.ts");
  });
});
