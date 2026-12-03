import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..");
const skillsDir = join(repoRoot, "skills");
const errors = [];

function walkMarkdown(dir) {
  const results = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...walkMarkdown(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(fullPath);
    }
  }

  return results;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---\n/);

  if (!match) {
    return null;
  }

  return match[1];
}

function stripFencedCodeBlocks(markdown) {
  return markdown.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1[ \t]*$/gm, "");
}

if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) {
  console.error("skills/ 디렉터리를 찾을 수 없습니다.");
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
    const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);
    const descMatch = frontmatter.match(/^description:\s*(.+)$/m);
    const parsedName = nameMatch?.[1]?.trim().replace(/^["']|["']$/g, "");
    const parsedDesc = descMatch?.[1]?.trim();

    if (parsedName !== skillName) {
      errors.push(
        `skills/${skillName}/SKILL.md: frontmatter name("${parsedName ?? ""}")이 디렉터리 이름과 다릅니다.`,
      );
    }

    if (!parsedDesc) {
      errors.push(`skills/${skillName}/SKILL.md: frontmatter description이 비어 있습니다.`);
    }

    if (/^\s*internal:\s*true\b/m.test(frontmatter)) {
      errors.push(
        `skills/${skillName}/SKILL.md: 공개 배포 저장소에서는 metadata.internal: true를 제거해야 합니다.`,
      );
    }
  }

  for (const mdFile of walkMarkdown(skillDir)) {
    const raw = readFileSync(mdFile, "utf8");
    const relPath = relative(repoRoot, mdFile);

    if (raw.includes("\r\n")) {
      errors.push(`${relPath}: CRLF 줄바꿈 대신 LF를 사용하세요.`);
    }

    const stripped = stripFencedCodeBlocks(raw);

    for (const match of stripped.matchAll(/\[[^\]]+\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      const href = match[1];

      if (/^(?:https?:|mailto:|#)/i.test(href)) {
        continue;
      }

      const target = resolve(dirname(mdFile), href);

      if (!existsSync(target)) {
        errors.push(`${relPath}: 깨진 상대 링크 (${href})`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error("스킬 검증에 실패했습니다:");
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log(`검증 완료: ${skillEntries.length}개 스킬 (${skillEntries.join(", ")})`);
