import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import process from "node:process";

const LEGACY_SKILL_NAMES = [
  "config-authoring",
  "project-structure",
  "documentation",
  "simple-korean",
  "skill-improvement",
] as const;

const TEST_FILE_PATTERN = /\.(?:test|spec|e2e)\.[^.]+$/u;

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

function parseFrontmatter(content: string): string | null {
  const match = /^---\n([\s\S]*?)\n---\n/u.exec(content);

  return match?.[1] ?? null;
}

function stripFencedCodeBlocks(markdown: string): string {
  return markdown.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1[ \t]*$/gmu, "");
}

export function validateSkillsDirectory(repoRoot: string): SkillValidationResult {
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

    const skillDir = join(skillsDir, skillName);
    const skillFile = join(skillDir, "SKILL.md");

    if (!existsSync(skillFile)) {
      errors.push(`skills/${skillName}: SKILL.md 파일이 없습니다.`);
      continue;
    }

    const content = readFileSync(skillFile, "utf8").replaceAll("\r\n", "\n");
    const frontmatter = parseFrontmatter(content);

    if (frontmatter === null) {
      errors.push(
        `skills/${skillName}/SKILL.md: YAML frontmatter가 없거나 형식이 올바르지 않습니다.`,
      );
    } else {
      const nameMatch = /^name:[ \t]*(.*)$/mu.exec(frontmatter);
      const descMatch = /^description:[ \t]*(.*)$/mu.exec(frontmatter);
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

      if (/^[ \t]*internal:[ \t]*true\b/mu.test(frontmatter)) {
        errors.push(
          `skills/${skillName}/SKILL.md: 공개 배포 저장소에서는 metadata.internal: true를 제거해야 합니다.`,
        );
      }
    }

    for (const file of walkFiles(skillDir)) {
      const relPath = relative(repoRoot, file).replaceAll("\\", "/");

      if (TEST_FILE_PATTERN.test(relPath)) {
        errors.push(
          `${relPath}: 배포 영역(skills/)에는 테스트 파일을 두지 마세요. scripts/ 또는 루트 e2e/에 배치합니다.`,
        );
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

      const stripped = stripFencedCodeBlocks(raw.replaceAll("\r\n", "\n"));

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

  return {
    skillNames: skillEntries,
    errors,
  };
}

function runCli(): number {
  const repoRoot = resolve(import.meta.dirname, "..");
  const result = validateSkillsDirectory(repoRoot);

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
