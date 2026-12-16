import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { test as base, describe, expect } from "vitest";

import { validateSkillsDirectory } from "./validate-skills.ts";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const DEMO_FILE = "skills/demo-skill/SKILL.md";
const DEMO_FRONTMATTER = "name: demo-skill\ndescription: Demo";
const DEMO_REFERENCE = "skills/demo-skill/references/guide.md";

const EXPECTED_SKILLS = [
  "agents-authoring",
  "ci-authoring",
  "code-architecture",
  "code-review",
  "debugging",
  "docs-authoring",
  "git-commit",
  "hono",
  "korean-editing",
  "pr-authoring",
  "react",
  "skill-authoring",
  "tailwindcss",
  "testing",
  "typescript",
  "zod",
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

function writeDemoSkill(repoDir: string, frontmatter: string, body = ""): Promise<void> {
  return writeRepoFile(repoDir, DEMO_FILE, `---\n${frontmatter}\n---\n${body}`);
}

const test = base.extend("tempRepo", async ({ onTestFinished }) => {
  const dir = await mkdtempDisposable(join(tmpdir(), "agent-skills-validate-"));
  onTestFinished(() => dir[Symbol.asyncDispose]());

  return dir.path;
});

describe("validateSkillsDirectory", () => {
  test("저장소의 공개 스킬 목록과 각 스킬의 tier를 검증한다", () => {
    const result = validateSkillsDirectory(REPO_ROOT, { requireTier: true });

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
        expect.stringContaining("공개 스킬을 숨기는 metadata.internal 값을 제거하세요."),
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

  test.for(["name: [", "plain text", "- one", "null"])(
    "잘못된 YAML 또는 매핑이 아닌 frontmatter를 거부한다 (%s)",
    async (frontmatter, { tempRepo }) => {
      await writeDemoSkill(tempRepo, frontmatter);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_FILE}: YAML frontmatter가 없거나 형식이 올바르지 않습니다.`,
      ]);
    },
  );

  test("디렉터리 이름과 표기가 같아도 YAML 숫자 name은 거부한다", async ({ tempRepo }) => {
    await writeRepoFile(
      tempRepo,
      "skills/123/SKILL.md",
      "---\nname: 123\ndescription: Demo\n---\n",
    );

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      "skills/123/SKILL.md: frontmatter name은 문자열이어야 합니다.",
    ]);
  });

  test("64자 스킬 이름은 허용하고 65자는 거부한다", async ({ tempRepo }) => {
    const name64 = "a".repeat(64);
    const name65 = "b".repeat(65);
    await writeRepoFile(
      tempRepo,
      `skills/${name64}/SKILL.md`,
      `---\nname: ${name64}\ndescription: Demo\n---\n`,
    );
    await writeRepoFile(
      tempRepo,
      `skills/${name65}/SKILL.md`,
      `---\nname: ${name65}\ndescription: Demo\n---\n`,
    );
    await writeDemoSkill(tempRepo, `name: ${name65}\ndescription: Demo`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `skills/${name65}: 스킬 이름은 64자 이하여야 합니다.`,
      `${DEMO_FILE}: frontmatter name("${name65}")이 디렉터리 이름과 다릅니다.`,
      `${DEMO_FILE}: frontmatter name은 64자 이하여야 합니다.`,
    ]);
  });

  test.for(['""', '"   "', ">-"])("빈 description을 거부한다 (%s)", async (value, { tempRepo }) => {
    await writeDemoSkill(tempRepo, `name: demo-skill\ndescription: ${value}`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: frontmatter description이 비어 있습니다.`,
    ]);
  });

  test("불리언 description을 거부한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, "name: demo-skill\ndescription: false");

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: frontmatter description은 문자열이어야 합니다.`,
    ]);
  });

  test("이모지를 포함한 1024 코드 포인트 description을 허용한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, `name: demo-skill\ndescription: ${"a".repeat(1023)}🙂`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test.for([
    { form: "한 줄", value: `${"a".repeat(1024)}🙂` },
    { form: "여러 줄", value: `>-\n  ${"a".repeat(1023)}\n  🙂` },
  ])("1025 코드 포인트 description을 거부한다 ($form)", async ({ value }, { tempRepo }) => {
    await writeDemoSkill(tempRepo, `name: demo-skill\ndescription: ${value}`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: frontmatter description은 1024자 이하여야 합니다(현재 1025자).`,
    ]);
  });

  test.for(["true", "1", '"true"', '"1"', '"  TRUE "', '" 1 "'])(
    "공개 스킬을 숨기는 metadata.internal을 거부한다 (%s)",
    async (value, { tempRepo }) => {
      await writeDemoSkill(tempRepo, `${DEMO_FRONTMATTER}\nmetadata: { internal: ${value} }`);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_FILE}: 공개 스킬을 숨기는 metadata.internal 값을 제거하세요.`,
      ]);
    },
  );

  test("description 안의 internal: true는 허용한다", async ({ tempRepo }) => {
    await writeDemoSkill(
      tempRepo,
      "name: demo-skill\ndescription: >-\n  Demo\n  internal: true\nmetadata: { internal: false }",
    );

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test("tier 필수 검사에서만 생략을 거부한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
    expect(validateSkillsDirectory(tempRepo, { requireTier: true }).errors).toEqual([
      expect.stringContaining("metadata.tier"),
    ]);
  });

  test.for(["tier: core", "tier: optional", "tier: meta", 'tier: stack, verified: "2026-12"'])(
    "유효한 스킬 메타데이터를 허용한다 (%s)",
    async (fields, { tempRepo }) => {
      await writeDemoSkill(tempRepo, `${DEMO_FRONTMATTER}\nmetadata: { ${fields} }`);

      expect(validateSkillsDirectory(tempRepo, { requireTier: true }).errors).toEqual([]);
    },
  );

  test.for(["unknown", "Core", "null", "1", "[stack]"])(
    "잘못된 metadata.tier를 거부한다 (%s)",
    async (tier, { tempRepo }) => {
      await writeDemoSkill(tempRepo, `${DEMO_FRONTMATTER}\nmetadata: { tier: ${tier} }`);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_FILE}: metadata.tier는 core, stack, optional, meta 중 하나여야 합니다.`,
      ]);
    },
  );

  test.for([
    "",
    "  verified: 202612",
    "  verified: [2026-12]",
    '  verified: "2026-1"',
    '  verified: "2026-00"',
    '  verified: "2026-13"',
    "  verified: 2026-12-15",
    "  verified: !!timestamp 2026-12-15",
  ])("stack의 검증 연월이 없거나 잘못되면 거부한다 (%s)", async (field, { tempRepo }) => {
    await writeDemoSkill(tempRepo, `${DEMO_FRONTMATTER}\nmetadata:\n  tier: stack\n${field}`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: metadata.verified는 유효한 YYYY-MM 형식의 문자열이어야 합니다.`,
    ]);
  });

  test.for([
    { count: 500, ending: "\n", label: "개행 있음", errors: [] },
    { count: 500, ending: "", label: "개행 없음", errors: [] },
    {
      count: 501,
      ending: "\n",
      label: "개행 있음",
      errors: [`${DEMO_FILE}: 본문은 500줄 이하여야 합니다(현재 501줄).`],
    },
    {
      count: 501,
      ending: "",
      label: "개행 없음",
      errors: [`${DEMO_FILE}: 본문은 500줄 이하여야 합니다(현재 501줄).`],
    },
  ])("파일 전체 $count 줄을 판정한다 ($label)", async ({ count, ending, errors }, { tempRepo }) => {
    const body = Array<string>(count - 4)
      .fill("line")
      .join("\n");
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, body + ending);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual(errors);
  });

  test.for([
    { char: "`", otherFence: "~~~~" },
    { char: "~", otherFence: "````" },
  ])(
    "들여쓴 $char 펜스 안의 링크와 레거시 이름을 무시한다",
    async ({ char, otherFence }, { tempRepo }) => {
      const fence = char.repeat(4);
      const body = [
        `  ${fence}md`,
        char.repeat(3),
        otherFence,
        `${fence} text`,
        `    ${fence}`,
        "[예제](inside.md) `project-structure`",
        `   ${char.repeat(5)}\t`,
        "[본문](outside.md)",
      ].join("\n");
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, body);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_FILE}: 깨진 상대 링크 (outside.md)`,
      ]);
    },
  );

  test("형제 스킬 링크는 거부하고 같은 스킬 안의 상위 디렉터리 링크는 허용한다", async ({
    tempRepo,
  }) => {
    await writeRepoFile(
      tempRepo,
      "skills/other-skill/SKILL.md",
      "---\nname: other-skill\ndescription: Other\n---\n",
    );
    await writeDemoSkill(
      tempRepo,
      DEMO_FRONTMATTER,
      "[형제](../other-skill/SKILL.md) [참고](references/guide.md)",
    );
    await writeRepoFile(tempRepo, DEMO_REFERENCE, "[본문](../SKILL.md)");

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: 스킬 디렉터리 밖을 참조하는 상대 링크 (../other-skill/SKILL.md)`,
    ]);
  });

  test("references는 1단계 깊이만 허용한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[참고](references/nested/deep.md)");
    await writeRepoFile(
      tempRepo,
      "skills/demo-skill/references/nested/deep.md",
      "# Nested reference\n",
    );

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      expect.stringContaining("references/는 1단계 깊이로 유지하세요"),
    ]);
  });

  test.for([
    { lines: 100, heading: "# 문서" },
    { lines: 101, heading: "## 목차" },
    { lines: 101, heading: "## Table of Contents" },
  ])("참고 문서 $lines 줄을 허용한다 ($heading)", async ({ lines, heading }, { tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[참고](references/guide.md#start)");
    await writeRepoFile(tempRepo, DEMO_REFERENCE, `${heading}\n${"line\n".repeat(lines - 1)}`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test.for(["# 문서", "## 목차예시", "~~~md\n## 목차\n~~~"])(
    "100줄을 초과한 참고 문서에 코드 펜스 밖 목차가 없으면 거부한다 (%s)",
    async (heading, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[참고](references/guide.md)");
      await writeRepoFile(tempRepo, DEMO_REFERENCE, "line\n".repeat(100) + heading);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_REFERENCE}: 100줄을 초과하는 참고 문서에는 ## 목차 또는 ## Table of Contents가 필요합니다.`,
      ]);
    },
  );

  test.for([
    "[참고](references/guide.md) [템플릿](assets/template.md)",
    "`references/guide.md#section` `assets/template.md`",
  ])("SKILL.md 본문에서 참조한 파일을 허용한다 (%s)", async (body, { tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, body);
    await writeRepoFile(tempRepo, DEMO_REFERENCE, "# Guide");
    await writeRepoFile(tempRepo, "skills/demo-skill/assets/template.md", "# Template");

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test("frontmatter·코드 펜스·다른 문서의 참조만 있는 파일을 거부한다", async ({ tempRepo }) => {
    await writeDemoSkill(
      tempRepo,
      'name: demo-skill\ndescription: "Demo `references/guide.md`"',
      "~~~md\n[참고](references/guide.md) `assets/sample.txt`\n~~~",
    );
    await writeRepoFile(tempRepo, DEMO_REFERENCE, "[예시](../assets/sample.txt)");
    await writeRepoFile(tempRepo, "skills/demo-skill/assets/sample.txt", "sample");

    expect(validateSkillsDirectory(tempRepo).errors.toSorted()).toEqual([
      "skills/demo-skill/assets/sample.txt: SKILL.md 본문에서 참조하지 않은 파일입니다.",
      `${DEMO_REFERENCE}: SKILL.md 본문에서 참조하지 않은 파일입니다.`,
    ]);
  });
});
