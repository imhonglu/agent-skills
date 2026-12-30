import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { mkdir, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";

import { test as base, describe, expect } from "vitest";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const SKILLS_DIR = join(REPO_ROOT, "skills");
const SKILLS_BIN = join(REPO_ROOT, "node_modules", ".bin", "skills");

function listSkillNames(output: string): string[] {
  const listing = stripVTControlCharacters(output).split(/Available Skills\r?\n/u)[1] ?? "";
  // CLI의 안내선 뒤에서 이름은 두 칸, 설명은 네 칸 들여씁니다.
  const names = listing.matchAll(/^(?:[│|] {2})? {2}(\S.*)$/gmu);
  return Array.from(names, ([, name = ""]) => name).sort();
}

function installSkills(source: string, consumerDir: string) {
  return spawnSync(SKILLS_BIN, ["add", source, "-a", "universal", "-y"], {
    cwd: consumerDir,
    encoding: "utf8",
  });
}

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

  await writeFile(
    join(dir.path, "package.json"),
    JSON.stringify({ name: "consumer", private: true, type: "module" }),
    "utf8",
  );

  return dir.path;
});

describe("skills CLI 배포 E2E", () => {
  test("skills add . --list가 skills/ 아래 모든 스킬을 탐색한다", () => {
    const expectedSkills = readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    const result = spawnSync(SKILLS_BIN, ["add", ".", "--list"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });

    expect(result.status).toBe(0);
    expect(listSkillNames(result.stdout)).toEqual(expectedSkills);
  });

  test("설치한 모든 references·assets의 경로와 내용이 보존되고 테스트 파일은 제외된다", async ({
    consumerDir,
  }) => {
    const installResult = installSkills(REPO_ROOT, consumerDir);

    expect(installResult.status).toBe(0);

    const installedRoot = join(consumerDir, ".agents", "skills");
    const installedFiles = walkFiles(installedRoot).map((file) =>
      relative(installedRoot, file).replaceAll("\\", "/"),
    );

    expect(installedFiles.some((file) => /\.(?:test|spec|e2e)\./u.test(file))).toBe(false);
    expect(installedFiles.some((file) => file.endsWith(".mts"))).toBe(false);

    const isResource = (path: string) => /^[^/]+\/(?:references|assets)\//u.test(path);
    const resources = walkFiles(SKILLS_DIR)
      .map((file) => relative(SKILLS_DIR, file).replaceAll("\\", "/"))
      .filter(isResource)
      .sort();
    expect(installedFiles.filter(isResource).sort()).toEqual(resources);

    for (const path of resources) {
      const source = await readFile(join(SKILLS_DIR, path));
      const installed = await readFile(join(installedRoot, path));
      expect({ [path]: installed }).toEqual({ [path]: source });
    }
  });

  test("소비자 저장소에 assets 템플릿의 경로와 내용이 보존된다", async ({ consumerDir }) => {
    await using source = await mkdtempDisposable(join(tmpdir(), "agent-skills-source-"));
    const skillDir = join(source.path, "skills", "demo-skill");
    const template = "## 변경 사항\n";
    await mkdir(join(skillDir, "assets"), { recursive: true });
    await Promise.all([
      writeFile(
        join(skillDir, "SKILL.md"),
        "---\nname: demo-skill\ndescription: Demo\n---\n# Demo\n[템플릿](assets/default-pr-template.md)\n",
      ),
      writeFile(join(skillDir, "assets", "default-pr-template.md"), template),
    ]);

    const result = installSkills(source.path, consumerDir);

    expect(result.status).toBe(0);
    const installedRoot = join(consumerDir, ".agents", "skills");
    const installedTemplate = join(installedRoot, "demo-skill", "assets", "default-pr-template.md");
    expect(walkFiles(installedRoot)).toContain(installedTemplate);
    expect(await readFile(installedTemplate, "utf8")).toBe(template);
  });
});
