import { mkdir, mkdtempDisposable, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { test as base, describe, expect } from "vitest";
import { parseDocument } from "yaml";

import { validateSkillsDirectory } from "./validate-skills.ts";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const DEMO_FILE = "skills/demo-skill/SKILL.md";
const DEMO_FRONTMATTER = "name: demo-skill\ndescription: Demo";
const DEMO_REFERENCE = "skills/demo-skill/references/guide.md";
const DEMO_SCRIPT = "skills/demo-skill/scripts/check.ts";
const TOC_ERROR = `${DEMO_REFERENCE}: 100줄을 초과하는 참고 문서의 첫 35줄 이내에 ## 목차 또는 ## Table of Contents가 필요합니다.`;
// 테스트 파일 자체의 철자 검사에 지시어가 적용되지 않도록 분리합니다.
const CSPELL_WORDS = "<!-- cspell" + ":words Demo -->";
const CSPELL_DISABLE = "<!--\n  CSpell" + ":disable\n-->";
const PLAIN_DISABLE = "cspell" + ":disable";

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
  return writeRepoFile(repoDir, DEMO_FILE, `---\n${frontmatter}\n---\n# Demo\n${body}`);
}

async function readSkillsByTier() {
  const skills = new Map<string, string[]>();
  const entries = await readdir(join(REPO_ROOT, "skills"), { withFileTypes: true });

  for (const entry of entries.filter((item) => item.isDirectory())) {
    const markdown = await readFile(join(REPO_ROOT, "skills", entry.name, "SKILL.md"), "utf8");
    const header = parseDocument(markdown.split(/^---$/mu)[1] ?? "");
    const tier = header.getIn(["metadata", "tier"]);
    if (typeof tier !== "string") {
      throw new Error(`${entry.name}: metadata.tier가 없습니다.`);
    }

    skills.set(tier, [...(skills.get(tier) ?? []), entry.name].sort());
  }

  return skills;
}

async function readReadmeSection(heading: string) {
  const readme = await readFile(join(REPO_ROOT, "README.md"), "utf8");
  const section = readme.split(`\n${heading}\n`)[1]?.split(/\n#{2,3} /u)[0];
  if (!section) {
    throw new Error(`README.md에 ${heading} 섹션이 없습니다.`);
  }
  return section;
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

  test("README의 스킬 분류 표가 각 SKILL.md의 metadata.tier와 일치한다", async () => {
    const skills = await readSkillsByTier();
    const section = await readReadmeSection("## 스킬 분류");
    const rows = section.matchAll(/^\|\s*`([^`]+)`\s*\|[^|]*\|([^|]*)\|$/gmu);
    const tiers = Array.from(rows, ([, tier, names = ""]) => [
      tier,
      names
        .replaceAll("`", "")
        .split(",")
        .map((name) => name.trim())
        .sort(),
    ]);

    expect(tiers).toHaveLength(skills.size);
    expect(tiers).toEqual(expect.arrayContaining([...skills]));
  });

  test("README의 코어 설치 명령이 core 스킬만 빠짐없이 설치한다", async () => {
    const skills = await readSkillsByTier();
    const section = await readReadmeSection("### 코어 설치");
    const command = section.replaceAll(/\\\r?\n/gu, " ");
    const names = /^npx skills add .+? --skill (.+)$/mu.exec(command)?.[1];

    expect(names).toBeDefined();
    expect(names?.trim().split(/\s+/u).sort()).toEqual(skills.get("core"));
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
        "# Demo",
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
      "---\nname: 123\ndescription: Demo\n---\n# Demo\n",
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
      `---\nname: ${name64}\ndescription: Demo\n---\n# Demo\n`,
    );
    await writeRepoFile(
      tempRepo,
      `skills/${name65}/SKILL.md`,
      `---\nname: ${name65}\ndescription: Demo\n---\n# Demo\n`,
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
      errors: [`${DEMO_FILE}: SKILL.md 전체는 500줄 이하여야 합니다(현재 501줄).`],
    },
    {
      count: 501,
      ending: "",
      label: "개행 없음",
      errors: [`${DEMO_FILE}: SKILL.md 전체는 500줄 이하여야 합니다(현재 501줄).`],
    },
  ])("파일 전체 $count 줄을 판정한다 ($label)", async ({ count, ending, errors }, { tempRepo }) => {
    const body = Array<string>(count - 5)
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
      "---\nname: other-skill\ndescription: Other\n---\n# Other\n",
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

  test.for(["", "#   ", "## Demo\n<!--\n# 숨김\n-->\n```md\n# 예제\n```", "# 제목\n# 중복"])(
    "본문에 비어 있지 않은 H1이 정확히 하나 있어야 한다 (%s)",
    async (body, { tempRepo }) => {
      await writeRepoFile(tempRepo, DEMO_FILE, `---\n${DEMO_FRONTMATTER}\n# 주석\n---\n${body}`);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_FILE}: 본문에 비어 있지 않은 H1 제목이 1개 있어야 합니다.`,
      ]);
    },
  );

  test("한 줄·여러 줄 HTML 주석 속 링크와 경로는 자원을 직접 참조하지 않는다", async ({
    tempRepo,
  }) => {
    await writeDemoSkill(
      tempRepo,
      DEMO_FRONTMATTER,
      [
        "<!-- [참고](references/guide.md) -->",
        "<!--\n`assets/sample.txt` [없음](missing.md) `project-structure`\n-->",
      ].join("\n"),
    );
    await writeRepoFile(tempRepo, DEMO_REFERENCE, "# Guide");
    await writeRepoFile(tempRepo, "skills/demo-skill/assets/sample.txt", "sample");

    expect(validateSkillsDirectory(tempRepo).errors.toSorted()).toEqual([
      "skills/demo-skill/assets/sample.txt: SKILL.md 본문에서 참조하지 않은 파일입니다.",
      `${DEMO_REFERENCE}: SKILL.md 본문에서 참조하지 않은 파일입니다.`,
    ]);
  });

  test.for([
    CSPELL_WORDS,
    CSPELL_DISABLE,
    "<!-- spell-checker" + ":disable -->",
    "<!-- 메모 cspell" + ":words x -->",
    PLAIN_DISABLE,
    `~~~md\n${PLAIN_DISABLE}\n~~~`,
    "SpellChecker" + "::disable",
    "spell" + ":ignore Demo",
    "Local" + "Words: Demo",
    "Local" + "Words Demo",
  ])(
    "SKILL.md와 참고 문서에서 인라인 CSpell 지시어를 거부한다 (%s)",
    async (source, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, `[참고](references/guide.md)\n${source}`);
      await writeRepoFile(tempRepo, DEMO_REFERENCE, source);

      expect(validateSkillsDirectory(tempRepo).errors.toSorted()).toEqual([
        `${DEMO_FILE}: 인라인 cspell: 지시어를 제거하세요.`,
        `${DEMO_REFERENCE}: 인라인 cspell: 지시어를 제거하세요.`,
      ]);
    },
  );

  test("frontmatter의 CSpell 지시어를 거부한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, `${DEMO_FRONTMATTER}\n# ${PLAIN_DISABLE}`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: 인라인 cspell: 지시어를 제거하세요.`,
    ]);
  });

  test.for([
    { path: "assets/pr.md", source: CSPELL_WORDS },
    { path: "assets/ci.yml", source: `# ${PLAIN_DISABLE}` },
    { path: "scripts/check.ts", source: `// ${PLAIN_DISABLE}` },
    { path: "scripts/check.ts", source: `const text = "${PLAIN_DISABLE}";` },
  ])(
    "배포 파일 원문의 CSpell 지시어를 거부한다 ($path, $source)",
    async ({ path, source }, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, `[파일](${path})`);
      await writeRepoFile(tempRepo, `skills/demo-skill/${path}`, source);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `skills/demo-skill/${path}: 인라인 cspell: 지시어를 제거하세요.`,
      ]);
    },
  );

  test("assets의 일반 HTML 작성 안내 주석은 허용한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[PR](assets/pr.md)");
    await writeRepoFile(tempRepo, "skills/demo-skill/assets/pr.md", "<!-- 변경이 필요한 이유 -->");

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test("단어 중간의 CSpell이나 대소문자가 다른 localWords는 허용한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, `prefix${PLAIN_DISABLE}\nlocalWords: Demo`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test.for(["references/ghost.md", "./assets/missing.yml", "scripts/check.ts"])(
    "없는 백틱 자원 경로를 거부한다 (%s)",
    async (path, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, `\`${path}\``);

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([
        `${DEMO_FILE}: 존재하지 않는 자원 경로 (${path})`,
      ]);
    },
  );

  test("디렉터리 설명은 허용하고 스킬 밖을 가리키는 백틱 경로를 거부한다", async ({ tempRepo }) => {
    await writeDemoSkill(
      tempRepo,
      DEMO_FRONTMATTER,
      "`references/` `assets/nested/` `scripts/` `references/../../outside.md`",
    );

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_FILE}: 스킬 디렉터리 밖을 참조하는 자원 경로 (references/../../outside.md)`,
    ]);
  });

  test("본문과 상대 문서의 주석·펜스·없는 제목은 앵커로 인정하지 않는다", async ({ tempRepo }) => {
    await writeDemoSkill(
      tempRepo,
      DEMO_FRONTMATTER,
      [
        "[숨김](#숨김) [예제](references/guide.md#example) [없음](#missing)",
        "<!--\n## 숨김\n-->",
      ].join("\n"),
    );
    await writeRepoFile(
      tempRepo,
      DEMO_REFERENCE,
      "~~~\n## Example\n~~~\n[본문](../SKILL.md#missing)",
    );

    expect(validateSkillsDirectory(tempRepo).errors.toSorted()).toEqual([
      `${DEMO_FILE}: 깨진 제목 앵커 (#missing)`,
      `${DEMO_FILE}: 깨진 제목 앵커 (#숨김)`,
      `${DEMO_FILE}: 깨진 제목 앵커 (references/guide.md#example)`,
      `${DEMO_REFERENCE}: 깨진 제목 앵커 (../SKILL.md#missing)`,
    ]);
  });

  test("한글·유니코드·대소문자·구두점과 중복 제목의 앵커를 처리한다", async ({ tempRepo }) => {
    await writeDemoSkill(
      tempRepo,
      DEMO_FRONTMATTER,
      "## 설치 안내!\n[설치](#설치-안내) [상세](references/guide.md#한글-café-1)",
    );
    await writeRepoFile(
      tempRepo,
      DEMO_REFERENCE,
      [
        "## 한글 Café?",
        "## 한글 Café?",
        "## 한글 Café?",
        "[처음](#한글-café) [끝](#한글-café-2) [본문](../SKILL.md#demo)",
      ].join("\n"),
    );

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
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
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[참고](references/guide.md)");
    await writeRepoFile(tempRepo, DEMO_REFERENCE, `${heading}\n${"line\n".repeat(lines - 1)}`);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });

  test.for(["# 문서", "## 목차예시", "~~~md\n## 목차\n~~~", "<!--\n## 목차\n-->"])(
    "100줄을 초과한 참고 문서에 유효한 목차가 없으면 거부한다 (%s)",
    async (heading, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[참고](references/guide.md)");
      await writeRepoFile(tempRepo, DEMO_REFERENCE, heading + "\n" + "line\n".repeat(100));

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([TOC_ERROR]);
    },
  );

  test.for([36, 99, 101])(
    "첫 H2인 목차도 35줄을 지나면 거부한다 (%i줄)",
    async (line, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "`references/guide.md`");
      await writeRepoFile(
        tempRepo,
        DEMO_REFERENCE,
        "line\n".repeat(line - 1) + "## 목차\n" + "line\n".repeat(101 - line),
      );

      expect(validateSkillsDirectory(tempRepo).errors).toEqual([TOC_ERROR]);
    },
  );

  test.for([
    { line: 35, errors: [] },
    { line: 36, errors: [TOC_ERROR] },
  ])(
    "참고 문서에서 첫 H2 이후의 목차 위치를 원본 줄로 판정한다 ($line 줄)",
    async ({ line, errors }, { tempRepo }) => {
      await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "`references/guide.md`");
      const prefix = "## 소개\n~~~\n~~~\n<!--\n-->\n" + "line\n".repeat(line - 6);
      await writeRepoFile(
        tempRepo,
        DEMO_REFERENCE,
        prefix + "## 목차\n" + "line\n".repeat(101 - line),
      );

      expect(validateSkillsDirectory(tempRepo).errors).toEqual(errors);
    },
  );

  test.for([
    "[참고](references/guide.md) [템플릿](assets/template.md)",
    "`references/guide.md#guide` `assets/template.md`",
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

  test("참고 문서에서만 참조한 배포 스크립트를 거부한다", async ({ tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "`references/guide.md`");
    await writeRepoFile(tempRepo, DEMO_REFERENCE, "[실행](../scripts/check.ts)");
    await writeRepoFile(tempRepo, DEMO_SCRIPT, "export const value = 1;");

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_SCRIPT}: SKILL.md 본문에서 참조하지 않은 파일입니다.`,
    ]);
  });

  test.for([
    'import { readFile } from "fs";',
    "import 'external';",
    'import type {\n  Config\n} from "external";',
    'export { check } from "./other.ts";',
    'export * from "node:unknown";',
    'await import("external");',
    'const load = require; load("external");',
    'require(/* module */ "path");',
    "await import(name);",
    'await import("node:fs" + suffix);',
    'const example = `${name}`;\nrequire("external");',
    'const r = /`/;\nimport x from "external";',
    'const r = /\'/; import x from "external";',
    'if (ready) /[`"]/.test(text); import x from "external";',
    'const ratio = a / b; await import("external");',
    'type Config = import("external").Config;',
    'import x = require("external");',
  ])("node: 내장 모듈임을 확인할 수 없는 의존성을 거부한다 (%s)", async (source, { tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "[검사](scripts/check.ts)");
    await writeRepoFile(tempRepo, DEMO_SCRIPT, source);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      expect.stringContaining(`${DEMO_SCRIPT}: node: 내장 모듈만 가져올 수 있습니다`),
    ]);
  });

  test.for([
    'import * as mod from "node:module"; let load; ({ createRequire: load } = mod); load(import.meta.url)("external");',
    'createRequire(import.meta.url)("external");',
    'import { createRequire as load } from "node:module"; load(import.meta.url)("external");',
    'import * as mod from "node:module"; mod.createRequire(import.meta.url)("external");',
    'import mod from "node:module"; mod["createRequire"](import.meta.url)("external");',
    'const { createRequire: load } = await import("node:module"); load(import.meta.url)("external");',
    'const { ["createRequire"]: load } = await import("node:module"); load(import.meta.url)("external");',
    'import mod from "node:module"; mod[("createRequire")](import.meta.url)("external");',
    'import mod from "node:module"; mod["createRequire" as const](import.meta.url)("external");',
    'import mod from "node:module"; mod["createRequire" satisfies string](import.meta.url)("external");',
    'import mod from "node:module"; mod["createRequire"!] (import.meta.url)("external");',
    'import mod from "node:module"; mod[<string>"createRequire"](import.meta.url)("external");',
    '((createRequire) as typeof createRequire)(import.meta.url)("external");',
  ])("createRequire를 통한 모듈 로드를 거부한다 (%s)", async (source, { tempRepo }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "`scripts/check.ts`");
    await writeRepoFile(tempRepo, DEMO_SCRIPT, source);

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([
      `${DEMO_SCRIPT}: node: 내장 모듈만 가져올 수 있습니다 (createRequire).`,
    ]);
  });

  test("직접 참조한 스크립트의 node: 내장 모듈과 주석·문자열 속 예제는 허용한다", async ({
    tempRepo,
  }) => {
    await writeDemoSkill(tempRepo, DEMO_FRONTMATTER, "`scripts/check.ts`");
    await writeRepoFile(
      tempRepo,
      DEMO_SCRIPT,
      [
        'import { readFile } from "node:fs/promises";',
        'export * from "node:path";',
        'await import("node:os");',
        'require("node:fs");',
        '(require as NodeJS.Require)("node:fs");',
        'require!("node:fs");',
        '(require<string>)("node:fs");',
        'const r = /import "external"|createRequire/;',
        "const ratio = a / b / c;",
        'const label = "createRequire";',
        '// import "external";',
        `const example = 'require("external")';`,
      ].join("\n"),
    );

    expect(validateSkillsDirectory(tempRepo).errors).toEqual([]);
  });
});
