import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import process from "node:process";

import { parse } from "yaml";

const LEGACY_SKILL_NAMES = [
  "config-authoring",
  "project-structure",
  "documentation",
  "simple-korean",
  "skill-improvement",
] as const;

const TEST_FILE_PATTERN = /\.(?:test|spec|e2e)\.[^.]+$/u;
const FRONTMATTER_PATTERN = /^---\n((?:[^\n]*\n)*?)---(?:\n|$)/u;
const LINK_PATTERN = /\[[^\]]*\]\(([^)#\s]+)(?:#[^)]*)?\)/gu;
const INLINE_PATH_PATTERN = /`((?:\.\/)?(?:references|assets)\/[^`#\n]+)(?:#[^`\n]*)?`/gu;
const VERIFIED_MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/u;
const ALLOWED_TIERS = new Set(["core", "stack", "optional", "meta"]);
const MAX_SKILL_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_SKILL_LINES = 500;
const MAX_REFERENCE_LINES_WITHOUT_TOC = 100;
// JavaScript의 \b는 한글과 줄 끝 사이를 단어 경계로 인식하지 않습니다.
const TOC_PATTERN = /^##[ \t]+(?:목차|Table of Contents)(?![\p{L}\p{N}_])/mu;

export interface SkillValidationResult {
  readonly skillNames: readonly string[];
  readonly errors: readonly string[];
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function countLines(content: string): number {
  return content.split("\n").length - Number(content.endsWith("\n"));
}

function parseFrontmatter(source: string | undefined): Record<string, unknown> | null {
  if (source === undefined) {
    return null;
  }

  try {
    const parsed: unknown = parse(source);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isInternal(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    (typeof value === "string" && /^(?:true|1)$/iu.test(value.trim()))
  );
}

function stripFencedCodeBlocks(markdown: string): string {
  const lines: string[] = [];
  let openFence: string | undefined;

  for (const line of markdown.split("\n")) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/su.exec(line);
    const fence = match?.[1];
    const rest = match?.[2] ?? "";

    if (openFence !== undefined) {
      if (fence?.startsWith(openFence) && /^[ \t]*$/u.test(rest)) {
        openFence = undefined;
      }
    } else if (fence !== undefined && (fence.startsWith("~") || !rest.includes("`"))) {
      openFence = fence;
    } else {
      lines.push(line);
    }
  }

  return lines.join("\n");
}

function collectReferencedFiles(body: string): Set<string> {
  const files = new Set<string>();

  for (const pattern of [LINK_PATTERN, INLINE_PATH_PATTERN]) {
    for (const [, path] of body.matchAll(pattern)) {
      if (path !== undefined && !/^[a-z]+:/iu.test(path)) {
        files.add(posix.normalize(path));
      }
    }
  }

  return files;
}

export function validateSkillsDirectory(
  repoRoot: string,
  options: { requireTier?: boolean } = {},
): SkillValidationResult {
  const skillsDir = join(repoRoot, "skills");
  const errors: string[] = [];

  if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) {
    return {
      skillNames: [],
      errors: ["skills/ 디렉터리를 찾을 수 없습니다."],
    };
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

    if (skillName.length > MAX_SKILL_NAME_LENGTH) {
      errors.push(
        `skills/${skillName}: 스킬 이름은 ${String(MAX_SKILL_NAME_LENGTH)}자 이하여야 합니다.`,
      );
    }

    const skillDir = join(skillsDir, skillName);
    const skillFile = join(skillDir, "SKILL.md");

    if (!existsSync(skillFile)) {
      errors.push(`skills/${skillName}: SKILL.md 파일이 없습니다.`);
      continue;
    }

    const content = readFileSync(skillFile, "utf8").replaceAll("\r\n", "\n");
    const lineCount = countLines(content);

    if (lineCount > MAX_SKILL_LINES) {
      errors.push(
        `skills/${skillName}/SKILL.md: 본문은 ${String(MAX_SKILL_LINES)}줄 이하여야 합니다(현재 ${String(lineCount)}줄).`,
      );
    }

    const header = FRONTMATTER_PATTERN.exec(content);
    const frontmatter = parseFrontmatter(header?.[1]);

    if (frontmatter === null) {
      errors.push(
        `skills/${skillName}/SKILL.md: YAML frontmatter가 없거나 형식이 올바르지 않습니다.`,
      );
    } else {
      const { name: parsedName, metadata } = frontmatter;
      const parsedDesc = frontmatter.description ?? "";

      if (typeof parsedName !== "string") {
        errors.push(`skills/${skillName}/SKILL.md: frontmatter name은 문자열이어야 합니다.`);
      } else if (parsedName !== skillName) {
        errors.push(
          `skills/${skillName}/SKILL.md: frontmatter name("${parsedName}")이 디렉터리 이름과 다릅니다.`,
        );
        if (parsedName.length > MAX_SKILL_NAME_LENGTH) {
          errors.push(
            `skills/${skillName}/SKILL.md: frontmatter name은 ${String(MAX_SKILL_NAME_LENGTH)}자 이하여야 합니다.`,
          );
        }
      }

      if (typeof parsedDesc !== "string") {
        errors.push(`skills/${skillName}/SKILL.md: frontmatter description은 문자열이어야 합니다.`);
      } else if (parsedDesc.trim().length === 0) {
        errors.push(`skills/${skillName}/SKILL.md: frontmatter description이 비어 있습니다.`);
      } else {
        const length = Array.from(parsedDesc).length;
        if (length > MAX_DESCRIPTION_LENGTH) {
          errors.push(
            `skills/${skillName}/SKILL.md: frontmatter description은 ${String(MAX_DESCRIPTION_LENGTH)}자 이하여야 합니다(현재 ${String(length)}자).`,
          );
        }
      }

      const fields: Record<string, unknown> = isRecord(metadata) ? metadata : {};
      const { internal, tier, verified } = fields;
      if (isInternal(internal)) {
        errors.push(
          `skills/${skillName}/SKILL.md: 공개 스킬을 숨기는 metadata.internal 값을 제거하세요.`,
        );
      }

      if (
        (options.requireTier || tier !== undefined) &&
        (typeof tier !== "string" || !ALLOWED_TIERS.has(tier))
      ) {
        errors.push(
          `skills/${skillName}/SKILL.md: metadata.tier는 ${[...ALLOWED_TIERS].join(", ")} 중 하나여야 합니다.`,
        );
      }

      if (
        (tier === "stack" || verified !== undefined) &&
        (typeof verified !== "string" || !VERIFIED_MONTH_PATTERN.test(verified))
      ) {
        errors.push(
          `skills/${skillName}/SKILL.md: metadata.verified는 유효한 YYYY-MM 형식의 문자열이어야 합니다.`,
        );
      }
    }

    const body = stripFencedCodeBlocks(content.slice(header?.[0].length ?? 0));
    const referencedFiles = collectReferencedFiles(body);

    for (const file of walkFiles(skillDir)) {
      const relPath = relative(repoRoot, file).replaceAll("\\", "/");
      const relInsideSkill = relative(skillDir, file).replaceAll("\\", "/");
      const isReference = relInsideSkill.startsWith("references/");

      if (TEST_FILE_PATTERN.test(relPath)) {
        errors.push(
          `${relPath}: 배포 영역(skills/)에는 테스트 파일을 두지 마세요. scripts/ 또는 루트 e2e/에 배치합니다.`,
        );
      }

      if (isReference && relInsideSkill.slice("references/".length).includes("/")) {
        errors.push(`${relPath}: references/는 1단계 깊이로 유지하세요(하위 디렉터리 중첩 금지).`);
      }

      const isAsset = relInsideSkill.startsWith("assets/");
      if ((isReference || isAsset) && !referencedFiles.has(relInsideSkill)) {
        errors.push(`${relPath}: SKILL.md 본문에서 참조하지 않은 파일입니다.`);
      }

      if (relPath.includes("/scripts/") && !relPath.endsWith(".ts")) {
        errors.push(`${relPath}: 배포용 스킬 스크립트는 .ts 확장자를 사용하세요.`);
      }

      if (!relPath.endsWith(".md")) {
        continue;
      }

      const raw = readFileSync(file, "utf8");

      if (raw.includes("\r\n")) {
        errors.push(`${relPath}: CRLF 줄바꿈 대신 LF를 사용하세요.`);
      }

      const markdown = raw.replaceAll("\r\n", "\n");
      const stripped = stripFencedCodeBlocks(markdown);

      if (
        isReference &&
        countLines(markdown) > MAX_REFERENCE_LINES_WITHOUT_TOC &&
        !TOC_PATTERN.test(stripped)
      ) {
        errors.push(
          `${relPath}: ${String(MAX_REFERENCE_LINES_WITHOUT_TOC)}줄을 초과하는 참고 문서에는 ## 목차 또는 ## Table of Contents가 필요합니다.`,
        );
      }

      for (const legacy of LEGACY_SKILL_NAMES) {
        const legacyPattern = new RegExp(`\`${legacy}\``, "u");

        if (legacyPattern.test(stripped)) {
          errors.push(`${relPath}: 개명된 이전 스킬 이름(\`${legacy}\`) 참조가 남아 있습니다.`);
        }
      }

      for (const match of stripped.matchAll(LINK_PATTERN)) {
        const href = match[1];

        if (href === undefined || /^(?:https?:|mailto:|#)/iu.test(href)) {
          continue;
        }

        const target = resolve(dirname(file), href);
        const relativeTarget = relative(skillDir, target);

        if (
          relativeTarget === ".." ||
          relativeTarget.startsWith(`..${sep}`) ||
          isAbsolute(relativeTarget)
        ) {
          errors.push(`${relPath}: 스킬 디렉터리 밖을 참조하는 상대 링크 (${href})`);
        } else if (!existsSync(target)) {
          errors.push(`${relPath}: 깨진 상대 링크 (${href})`);
        }
      }
    }
  }

  return {
    skillNames: skillEntries,
    errors,
  };
}

function runCli(): number {
  const repoRoot = resolve(import.meta.dirname, "..");
  const result = validateSkillsDirectory(repoRoot, { requireTier: true });

  if (result.errors.length > 0) {
    process.stderr.write("스킬 검증에 실패했습니다:\n");

    for (const error of result.errors) {
      process.stderr.write(`- ${error}\n`);
    }

    return 1;
  }

  process.stdout.write(
    `검증 완료: ${String(result.skillNames.length)}개 스킬 (${result.skillNames.join(", ")})\n`,
  );

  return 0;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  process.exitCode = runCli();
}
