import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { test as base, describe, expect } from "vitest";

import { validateSkillsDirectory } from "./validate-skills.ts";

const REPO_ROOT = resolve(import.meta.dirname, "..");

const EXPECTED_SKILLS = [
  "agents-authoring",
  "code-architecture",
  "code-review",
  "debugging",
  "docs-authoring",
  "git-commit",
  "korean-editing",
  "pr-authoring",
  "skill-authoring",
  "skill-eval",
  "testing",
  "typescript",
] as const;

async function writeRepoFile(
  repoDir: string,
  relativePath: string,
  content: string,
): Promise<void> {
  const target = join(repoDir, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");
}

const test = base.extend("tempRepo", async ({ onTestFinished }) => {
  const dir = await mkdtempDisposable(join(tmpdir(), "agent-skills-validate-"));
  onTestFinished(() => dir[Symbol.asyncDispose]());

  return dir.path;
});

describe("validateSkillsDirectory", () => {
  test("저장소의 12개 공개 스킬이 모든 규칙을 통과한다", () => {
    const result = validateSkillsDirectory(REPO_ROOT);

    expect(result.errors).toEqual([]);
    expect(result.skillNames).toEqual(EXPECTED_SKILLS);
  });

  test("skills 디렉터리가 없으면 오류를 반환한다", ({ tempRepo }) => {
    const result = validateSkillsDirectory(tempRepo);

    expect(result.skillNames).toEqual([]);
    expect(result.errors).toContain("skills/ 디렉터리를 찾을 수 없습니다.");
  });

  test("비-kebab-case 이름·누락된 SKILL.md·메타데이터 오류를 보고한다", async ({ tempRepo }) => {
    await writeRepoFile(tempRepo, "skills/BadName/README.md", "# empty\n");
    await writeRepoFile(
      tempRepo,
      "skills/valid-name/SKILL.md",
      [
        "---",
        "name: other-name",
        "description:",
        "metadata:",
        "  internal: true",
        "---",
        "# Title",
        "",
      ].join("\n"),
    );

    const result = validateSkillsDirectory(tempRepo);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("skills/BadName: 디렉터리 이름은 kebab-case여야 합니다."),
        expect.stringContaining("skills/BadName: SKILL.md 파일이 없습니다."),
        expect.stringContaining('frontmatter name("other-name")이 디렉터리 이름과 다릅니다.'),
        expect.stringContaining("frontmatter description이 비어 있습니다."),
        expect.stringContaining("metadata.internal: true를 제거해야 합니다."),
      ]),
    );
  });

  test("배포 영역(skills/) 안의 테스트 파일과 비-.ts 스크립트를 거부한다", async ({ tempRepo }) => {
    await writeRepoFile(
      tempRepo,
      "skills/demo-skill/SKILL.md",
      "---\nname: demo-skill\ndescription: Demo\n---\n\n# Demo\n",
    );
    await writeRepoFile(tempRepo, "skills/demo-skill/scripts/helper.mts", "export const x = 1;\n");
    await writeRepoFile(
      tempRepo,
      "skills/demo-skill/scripts/helper.test.ts",
      "export const y = 1;\n",
    );

    const result = validateSkillsDirectory(tempRepo);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "skills/demo-skill/scripts/helper.mts: 배포용 스킬 스크립트는 .ts 확장자를 사용하세요.",
        ),
        expect.stringContaining(
          "skills/demo-skill/scripts/helper.test.ts: 배포 영역(skills/)에는 테스트 파일을 두지 마세요.",
        ),
      ]),
    );
  });

  test("레거시 스킬 이름·깨진 상대 링크·CRLF는 거부하고 코드 펜스 안 참조는 허용한다", async ({
    tempRepo,
  }) => {
    await writeRepoFile(
      tempRepo,
      "skills/demo-skill/SKILL.md",
      [
        "---",
        "name: demo-skill",
        "description: Demo",
        "---",
        "",
        "이전 `config-authoring` 참조와 [없는 문서](references/missing.md).",
        "",
        "```md",
        "`project-structure`",
        "```",
        "",
      ].join("\r\n"),
    );

    const result = validateSkillsDirectory(tempRepo);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("CRLF 줄바꿈 대신 LF를 사용하세요."),
        expect.stringContaining("개명된 이전 스킬 이름(`config-authoring`) 참조가 남아 있습니다."),
        expect.stringContaining("깨진 상대 링크 (references/missing.md)"),
      ]),
    );
    expect(result.errors.join("\n")).not.toContain("`project-structure`");
  });
});
