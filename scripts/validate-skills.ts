import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import process from "node:process";

import * as ts from "typescript/ast";
import { API } from "typescript/sync";
import { parse } from "yaml";

const LEGACY_SKILL_NAMES = [
  "config-authoring",
  "project-structure",
  "documentation",
  "simple-korean",
  "skill-improvement",
] as const;

const TEST_FILE_PATTERN = /\.(?:test|spec|e2e)\.[^.]+$/u;
// cspell-lib의 InDocSettings는 원문에서 두 지시어의 대소문자를 서로 다르게 판정합니다.
// https://github.com/streetsidesoftware/cspell/blob/main/packages/cspell-lib/src/lib/Settings/InDocSettings.ts
const CSPELL_DIRECTIVE = /\b(?:spell-?checker|c?spell)::?/i;
const LOCAL_WORDS_DIRECTIVE = /\bLocalWords:?/u;
const FRONTMATTER_PATTERN = /^---\n((?:[^\n]*\n)*?)---(?:\n|$)/u;
const LINK_PATTERN = /\[[^\]]*\]\(([^)#\s]*)(?:#([^)\s]*))?\)/gu;
const INLINE_PATH_PATTERN = /`((?:\.\/)?(?:references|assets|scripts)\/[^`#\n]+)(?:#([^`\n]*))?`/gu;
const VERIFIED_MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/u;
const ALLOWED_TIERS = new Set(["core", "stack", "optional", "meta"]);
const MAX_SKILL_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_SKILL_LINES = 500;
const MAX_REFERENCE_LINES_WITHOUT_TOC = 100;
const MAX_TOC_LINE = 35;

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
      continue;
    }

    // 목차 위치는 원본 줄 번호로 판정합니다.
    lines.push("");
  }

  return lines.join("\n");
}

/** GitHub 제목 앵커는 문서 안에서 이미 사용한 이름을 건너뜁니다. */
function addHeadingAnchor(anchors: Set<string>, title: string) {
  const slug = title
    .replaceAll(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replaceAll(/<[^>]*>/gu, "")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{M}\p{N}_ -]/gu, "")
    .replaceAll(" ", "-");
  let anchor = slug;
  let index = 0;
  while (anchors.has(anchor)) {
    index += 1;
    anchor = `${slug}-${String(index)}`;
  }
  anchors.add(anchor);
}

/** 예제와 주석을 제외한 본문에서 제목, 목차 위치, 링크를 함께 수집합니다. */
function parseMarkdown(markdown: string) {
  const prose = stripFencedCodeBlocks(markdown);
  const body = prose.replaceAll(/<!--[\s\S]*?-->/gu, (comment) =>
    comment.replaceAll(/[^\n]/gu, ""),
  );
  const anchors = new Set<string>();
  let h1Count = 0;
  let hasTopToc = false;

  const lines = body.trimEnd().split("\n");
  for (const [index, line] of lines.entries()) {
    const [, level, text] = /^ {0,3}(#{1,6})([ \t]+.*)$/u.exec(line) ?? [];
    const title = text?.replace(/[ \t]+#+[ \t]*$/u, "").trim();
    if (!title) {
      continue;
    }

    addHeadingAnchor(anchors, title);
    if (level === "#") {
      h1Count += 1;
    } else if (
      level === "##" &&
      index < MAX_TOC_LINE &&
      (title === "목차" || title === "Table of Contents")
    ) {
      hasTopToc = true;
    }
  }

  const links = [];
  for (const pattern of [LINK_PATTERN, INLINE_PATH_PATTERN]) {
    const inline = pattern === INLINE_PATH_PATTERN;
    for (const [, path = "", fragment] of body.matchAll(pattern)) {
      if (/^(?:https?:|mailto:)/iu.test(path) || (inline && /\/\.{0,2}$/u.test(path))) {
        continue;
      }
      links.push({ path, fragment, inline });
    }
  }

  return { body, anchors, h1Count, hasTopToc, links };
}

function isOutside(dir: string, target: string): boolean {
  const path = relative(dir, target);
  return path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path);
}

function hasAnchor(anchors: ReadonlySet<string>, fragment: string): boolean {
  try {
    return anchors.has(decodeURIComponent(fragment));
  } catch {
    return false;
  }
}

/** 백틱 자원은 스킬 루트, Markdown 링크는 해당 문서의 위치를 기준으로 해석합니다. */
function validateLinks(
  skillDir: string,
  documents: ReadonlyMap<string, ReturnType<typeof parseMarkdown>>,
  repoRoot: string,
) {
  const errors: string[] = [];
  const root = realpathSync(skillDir);
  for (const [file, { links }] of documents) {
    const relPath = relative(repoRoot, file).replaceAll("\\", "/");
    for (const { path, fragment, inline } of links) {
      const target = path ? resolve(inline ? skillDir : dirname(file), path) : file;
      const kind = inline ? "자원 경로" : "상대 링크";
      const exists = existsSync(target);
      if (isOutside(skillDir, target) || (exists && isOutside(root, realpathSync(target)))) {
        errors.push(`${relPath}: 스킬 디렉터리 밖을 참조하는 ${kind} (${path})`);
      } else if (!exists || (inline && !statSync(target).isFile())) {
        errors.push(`${relPath}: ${inline ? "존재하지 않는" : "깨진"} ${kind} (${path})`);
      } else if (fragment && target.endsWith(".md")) {
        const document = documents.get(target);
        if (!document || !hasAnchor(document.anchors, fragment)) {
          errors.push(`${relPath}: 깨진 제목 앵커 (${path}#${fragment})`);
        }
      }
    }
  }
  return errors;
}

/**
 * 정규식 리터럴과 나눗셈을 구분하고 타입 전용 import까지 검사하도록 원문을 파싱합니다.
 * 독립 소스 파일로 파싱하므로 저장소 설정이나 외부 모듈을 불러올 필요가 없습니다.
 * @see https://github.com/microsoft/typescript-go
 */
function parseScript(source: string) {
  using api = new API();
  using script = api.createSourceFile("/script.ts", source);
  return script.sourceFile;
}

// TypeScript 7.1의 공개 typescript/ast 표면에서 isOuterExpression·skipOuterExpressions가 @internal로 제외되어
// 공개 노드 가드로 동등한 래퍼 해제 함수를 유지합니다.
// https://github.com/microsoft/typescript-go
type OuterExpression =
  | ts.ParenthesizedExpression
  | ts.TypeAssertion
  | ts.AsExpression
  | ts.SatisfiesExpression
  | ts.ExpressionWithTypeArguments
  | ts.NonNullExpression
  | ts.PartiallyEmittedExpression;

function isOuterExpression(node: ts.Node): node is OuterExpression {
  return (
    ts.isParenthesizedExpression(node) ||
    ts.isTypeAssertion(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isExpressionWithTypeArguments(node) ||
    ts.isNonNullExpression(node) ||
    ts.isPartiallyEmittedExpression(node)
  );
}

function skipOuterExpressions(node: ts.Expression): ts.Expression {
  let current = node;
  while (isOuterExpression(current)) {
    current = current.expression;
  }
  return current;
}

/** 별칭으로 가져오거나 구조 분해한 모듈 로더도 원래 이름으로 판정합니다. */
function loaderName(node: ts.Node): string | undefined {
  if (ts.isCallExpression(node)) {
    node = skipOuterExpressions(node.expression);
    if (ts.isIdentifier(node)) {
      return node.text;
    }
  }

  let key: ts.Expression;
  if (ts.isImportSpecifier(node) || ts.isBindingElement(node) || ts.isPropertyAssignment(node)) {
    const name = ts.isPropertyAssignment(node) ? node.name : (node.propertyName ?? node.name);
    if (!name || !ts.isComputedPropertyName(name)) {
      return name && (ts.isIdentifier(name) || ts.isStringLiteralLikeNode(name))
        ? name.text
        : undefined;
    }
    key = name.expression;
  } else if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  } else if (ts.isElementAccessExpression(node)) {
    key = node.argumentExpression;
  } else {
    return undefined;
  }

  const literal = skipOuterExpressions(key);
  return ts.isStringLiteralLikeNode(literal) ? literal.text : undefined;
}

/** 명시적인 node: 내장 모듈만 허용하고 반환된 로더의 호출을 추적할 수 없는 createRequire는 거부합니다. */
function invalidScriptImports(source: string) {
  const invalid = new Set<string>();

  function checkSpecifier(node: ts.Node | undefined) {
    if (
      !node ||
      !ts.isStringLiteralLikeNode(node) ||
      !node.text.startsWith("node:") ||
      !isBuiltin(node.text)
    ) {
      invalid.add(node?.getText() ?? "");
    }
  }

  function visit(node: ts.Node): void {
    const loader = loaderName(node);
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) {
        checkSpecifier(node.moduleSpecifier);
      }
    } else if (ts.isExternalModuleReference(node)) {
      checkSpecifier(node.expression);
    } else if (ts.isImportTypeNode(node)) {
      checkSpecifier(ts.isLiteralTypeNode(node.argument) ? node.argument.literal : node.argument);
    } else if (loader === "createRequire") {
      invalid.add("createRequire");
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || loader === "require")
    ) {
      checkSpecifier(node.arguments[0]);
    } else if (
      ts.isIdentifier(node) &&
      node.text === "require" &&
      !(
        (ts.isPropertyAccessExpression(node.parent) || ts.isPropertyAssignment(node.parent)) &&
        node.parent.name === node
      )
    ) {
      let target: ts.Node = node;
      while (isOuterExpression(target.parent)) {
        target = target.parent;
      }
      if (!ts.isCallExpression(target.parent) || target.parent.expression !== target) {
        invalid.add("require");
      }
    }

    node.forEachChild(visit);
  }

  visit(parseScript(source));
  return invalid;
}

export function validateSkillsDirectory(
  repoRoot: string,
  options: { requireTier?: boolean } = {},
): SkillValidationResult {
  const skillsDir = resolve(repoRoot, "skills");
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

    const skillSource = readFileSync(skillFile, "utf8");
    const content = skillSource.replaceAll("\r\n", "\n");
    const lineCount = countLines(content);

    if (lineCount > MAX_SKILL_LINES) {
      errors.push(
        `skills/${skillName}/SKILL.md: SKILL.md 전체는 ${String(MAX_SKILL_LINES)}줄 이하여야 합니다(현재 ${String(lineCount)}줄).`,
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

    const skill = parseMarkdown(content.slice(header?.[0].length ?? 0));
    if (skill.h1Count !== 1) {
      errors.push(
        `skills/${skillName}/SKILL.md: 본문에 비어 있지 않은 H1 제목이 1개 있어야 합니다.`,
      );
    }
    const referencedFiles = new Set(skill.links.map(({ path }) => resolve(skillDir, path)));
    const documents = new Map<string, typeof skill>();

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
      const isScript = relInsideSkill.startsWith("scripts/") && file.endsWith(".ts");
      if ((isReference || isAsset || isScript) && !referencedFiles.has(file)) {
        errors.push(`${relPath}: SKILL.md 본문에서 참조하지 않은 파일입니다.`);
      }

      if (relPath.includes("/scripts/") && !relPath.endsWith(".ts")) {
        errors.push(`${relPath}: 배포용 스킬 스크립트는 .ts 확장자를 사용하세요.`);
      }

      const raw = file === skillFile ? skillSource : readFileSync(file, "utf8");
      if (CSPELL_DIRECTIVE.test(raw) || LOCAL_WORDS_DIRECTIVE.test(raw)) {
        errors.push(`${relPath}: 인라인 cspell: 지시어를 제거하세요.`);
      }

      if (isScript) {
        for (const name of invalidScriptImports(raw)) {
          errors.push(`${relPath}: node: 내장 모듈만 가져올 수 있습니다 (${name}).`);
        }
      }

      if (!relPath.endsWith(".md")) {
        continue;
      }

      if (raw.includes("\r\n")) {
        errors.push(`${relPath}: CRLF 줄바꿈 대신 LF를 사용하세요.`);
      }

      const markdown = raw.replaceAll("\r\n", "\n");
      const document = file === skillFile ? skill : parseMarkdown(markdown);
      documents.set(file, document);

      if (
        isReference &&
        countLines(markdown) > MAX_REFERENCE_LINES_WITHOUT_TOC &&
        !document.hasTopToc
      ) {
        errors.push(
          `${relPath}: ${String(MAX_REFERENCE_LINES_WITHOUT_TOC)}줄을 초과하는 참고 문서의 첫 ${String(MAX_TOC_LINE)}줄 이내에 ## 목차 또는 ## Table of Contents가 필요합니다.`,
        );
      }

      for (const legacy of LEGACY_SKILL_NAMES) {
        const legacyPattern = new RegExp(`\`${legacy}\``, "u");

        if (legacyPattern.test(document.body)) {
          errors.push(`${relPath}: 개명된 이전 스킬 이름(\`${legacy}\`) 참조가 남아 있습니다.`);
        }
      }
    }
    errors.push(...validateLinks(skillDir, documents, repoRoot));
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
