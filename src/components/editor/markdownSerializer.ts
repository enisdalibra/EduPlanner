/**
 * Lossless Markdown <-> TipTap JSON serializer tailored for EduPlanner.
 *
 * Guarantees round-trip fidelity for EduPlanner-specific Markdown syntax:
 * - Quiz answer markers: `[*]`
 * - Inline and block KaTeX math: `$...$`, `$$...$$`
 * - Mermaid fenced code blocks: ```` ```mermaid ````
 * - Custom image float syntax: `![kiri|40%|alt](url)`, `![kanan|300px|caption](url)`
 * - Obsidian wiki-image syntax: `![[url|left]]`
 * - Local Image Asset references: `asset://<uuid>`
 *
 * Intentionally excludes raw HTML formatting (underline, color, alignment, font)
 * so stored notes remain 100% pure Markdown and CSP-safe (ADR-0004).
 */

export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDoc extends TipTapNode {
  type: 'doc';
  content: TipTapNode[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizeLineEndings(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

function createEmptyParagraph(): TipTapNode {
  return { type: 'paragraph' };
}

function createTextNode(text: string, marks?: TipTapMark[]): TipTapNode {
  if (marks && marks.length > 0) {
    return { type: 'text', text, marks };
  }
  return { type: 'text', text };
}

function appendText(nodes: TipTapNode[], text: string, marks?: TipTapMark[]): void {
  if (!text) return;
  const last = nodes[nodes.length - 1];
  if (
    last &&
    last.type === 'text' &&
    (!marks || marks.length === 0) &&
    (!last.marks || last.marks.length === 0)
  ) {
    last.text = `${last.text ?? ''}${text}`;
    return;
  }
  nodes.push(createTextNode(text, marks));
}

function applyMarkToNodes(nodes: TipTapNode[], mark: TipTapMark): TipTapNode[] {
  return nodes.map((node) => {
    if (node.type !== 'text') return node;
    const existing = node.marks ?? [];
    if (existing.some((m) => m.type === mark.type)) {
      return node;
    }
    return {
      ...node,
      marks: [...existing, mark],
    };
  });
}

/**
 * Parses a Markdown link/image destination starting right after `(`.
 * Supports balanced parentheses (e.g., `Sel_(biologi).jpg`) and optional `"title"`.
 */
function parseDestination(
  text: string,
  openParenIndex: number,
): { url: string; title: string | null; endIndex: number } | null {
  if (text[openParenIndex] !== '(') return null;

  let i = openParenIndex + 1;
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i += 1;

  let url = '';
  if (text[i] === '<') {
    const closeAngle = text.indexOf('>', i + 1);
    if (closeAngle === -1) return null;
    url = text.slice(i + 1, closeAngle).trim();
    i = closeAngle + 1;
  } else {
    let depth = 0;
    const start = i;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '\\' && i + 1 < text.length) {
        i += 2;
        continue;
      }
      if (ch === '(') {
        depth += 1;
      } else if (ch === ')') {
        if (depth === 0) break;
        depth -= 1;
      } else if (ch === ' ' || ch === '\t' || ch === '\n') {
        break;
      }
      i += 1;
    }
    url = text.slice(start, i);
  }

  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i += 1;

  let title: string | null = null;
  if (text[i] === '"' || text[i] === "'") {
    const quote = text[i];
    i += 1;
    const titleStart = i;
    while (i < text.length && text[i] !== quote) {
      if (text[i] === '\\' && i + 1 < text.length) {
        i += 2;
        continue;
      }
      i += 1;
    }
    if (text[i] !== quote) return null;
    title = text.slice(titleStart, i);
    i += 1;
    while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i += 1;
  }

  if (text[i] !== ')') return null;

  return {
    url: url.trim(),
    title,
    endIndex: i + 1,
  };
}

function findMatchingBracket(text: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      i += 1;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9_]/.test(ch));
}

// ─── Inline Parser ────────────────────────────────────────────────────────────

export function parseInlineMarkdown(text: string): TipTapNode[] {
  const nodes: TipTapNode[] = [];
  let i = 0;

  while (i < text.length) {
    // 1. Inline code (`...` or ``...``)
    if (text[i] === '`') {
      let tickCount = 0;
      while (text[i + tickCount] === '`') tickCount += 1;
      const delimiter = '`'.repeat(tickCount);
      const closeIndex = text.indexOf(delimiter, i + tickCount);
      if (closeIndex !== -1) {
        let code = text.slice(i + tickCount, closeIndex);
        if (code.length >= 2 && code.startsWith(' ') && code.endsWith(' ') && code.trim().length > 0) {
          code = code.slice(1, -1);
        }
        nodes.push(createTextNode(code, [{ type: 'code' }]));
        i = closeIndex + tickCount;
        continue;
      }
    }

    // 2. Inline math ($...$) — keep verbatim so _ / * / \ inside LaTeX are never corrupted
    if (
      text[i] === '$' &&
      text[i + 1] !== '$' &&
      (i === 0 || text[i - 1] !== '\\') &&
      text[i + 1] !== ' ' &&
      text[i + 1] !== '\t' &&
      i + 1 < text.length
    ) {
      let close = i + 1;
      let found = -1;
      while (close < text.length) {
        if (text[close] === '\\') {
          close += 2;
          continue;
        }
        if (text[close] === '\n') break;
        if (
          text[close] === '$' &&
          text[close + 1] !== '$' &&
          text[close - 1] !== ' ' &&
          text[close - 1] !== '\t'
        ) {
          found = close;
          break;
        }
        close += 1;
      }
      if (found !== -1 && found > i + 1) {
        appendText(nodes, text.slice(i, found + 1));
        i = found + 1;
        continue;
      }
    }

    // 3. Obsidian wiki-image ![[...]] — preserve verbatim as plain text
    if (text.startsWith('![[', i)) {
      const closeWiki = text.indexOf(']]', i + 3);
      if (closeWiki !== -1) {
        appendText(nodes, text.slice(i, closeWiki + 2));
        i = closeWiki + 2;
        continue;
      }
    }

    // 4. EduPlanner quiz answer marker [*] — preserve verbatim as plain text
    if (text.startsWith('[*]', i)) {
      appendText(nodes, '[*]');
      i += 3;
      continue;
    }

    // 5. Standard Markdown image ![alt](url)
    if (text[i] === '!' && text[i + 1] === '[') {
      const closeBracket = findMatchingBracket(text, i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const dest = parseDestination(text, closeBracket + 1);
        if (dest && dest.url) {
          const alt = text.slice(i + 2, closeBracket);
          const attrs: Record<string, unknown> = {
            src: dest.url,
            alt,
          };
          if (dest.title !== null) {
            attrs.title = dest.title;
          }
          nodes.push({ type: 'image', attrs });
          i = dest.endIndex;
          continue;
        }
      }
    }

    // 6. Standard Markdown link [label](url)
    if (text[i] === '[') {
      const closeBracket = findMatchingBracket(text, i);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const dest = parseDestination(text, closeBracket + 1);
        if (dest && dest.url) {
          const label = text.slice(i + 1, closeBracket);
          const inner = label ? parseInlineMarkdown(label) : [createTextNode(dest.url)];
          const linkMark: TipTapMark = {
            type: 'link',
            attrs: {
              href: dest.url,
              target: null,
              rel: 'noopener noreferrer nofollow',
            },
          };
          nodes.push(...applyMarkToNodes(inner, linkMark));
          i = dest.endIndex;
          continue;
        }
      }
    }

    // 7. Bold + Italic (***text***)
    if (text.startsWith('***', i) && text[i + 3] && text[i + 3] !== ' ') {
      const close = text.indexOf('***', i + 3);
      if (close !== -1 && text[close - 1] !== ' ') {
        const inner = parseInlineMarkdown(text.slice(i + 3, close));
        nodes.push(...applyMarkToNodes(applyMarkToNodes(inner, { type: 'bold' }), { type: 'italic' }));
        i = close + 3;
        continue;
      }
    }

    // 8. Bold (**text** or __text__)
    if (
      (text.startsWith('**', i) || (text.startsWith('__', i) && !isWordChar(text[i - 1]))) &&
      text[i + 2] &&
      text[i + 2] !== ' '
    ) {
      const delim = text.slice(i, i + 2);
      const close = text.indexOf(delim, i + 2);
      if (
        close !== -1 &&
        text[close - 1] !== ' ' &&
        (delim !== '__' || !isWordChar(text[close + 2]))
      ) {
        const inner = parseInlineMarkdown(text.slice(i + 2, close));
        nodes.push(...applyMarkToNodes(inner, { type: 'bold' }));
        i = close + 2;
        continue;
      }
    }

    // 9. Strikethrough (~~text~~)
    if (text.startsWith('~~', i) && text[i + 2] && text[i + 2] !== ' ') {
      const close = text.indexOf('~~', i + 2);
      if (close !== -1 && text[close - 1] !== ' ') {
        const inner = parseInlineMarkdown(text.slice(i + 2, close));
        nodes.push(...applyMarkToNodes(inner, { type: 'strike' }));
        i = close + 2;
        continue;
      }
    }

    // 10. Italic (*text* or _text_)
    if (
      (text[i] === '*' && text[i + 1] !== '*') ||
      (text[i] === '_' && text[i + 1] !== '_' && !isWordChar(text[i - 1]))
    ) {
      const delim = text[i];
      if (text[i + 1] && text[i + 1] !== ' ') {
        let searchFrom = i + 1;
        let close = -1;
        while (searchFrom < text.length) {
          const idx = text.indexOf(delim, searchFrom);
          if (idx === -1) break;
          if (
            text[idx - 1] !== ' ' &&
            text[idx - 1] !== '\\' &&
            text[idx + 1] !== delim &&
            (delim !== '_' || !isWordChar(text[idx + 1]))
          ) {
            close = idx;
            break;
          }
          searchFrom = idx + 1;
        }
        if (close !== -1) {
          const inner = parseInlineMarkdown(text.slice(i + 1, close));
          nodes.push(...applyMarkToNodes(inner, { type: 'italic' }));
          i = close + 1;
          continue;
        }
      }
    }

    // Default: consume plain character
    appendText(nodes, text[i]);
    i += 1;
  }

  return nodes;
}

// ─── Block Parser ─────────────────────────────────────────────────────────────

const FENCE_OPEN_RE = /^([`~]{3,})(.*)$/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const HR_RE = /^(?:\s*[-*_]\s*){3,}$/;
const BLOCKQUOTE_RE = /^>\s?(.*)$/;
const TASK_ITEM_RE = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/;
const BULLET_ITEM_RE = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED_ITEM_RE = /^(\s*)(\d+)\.\s+(.*)$/;
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$|^\s*\|\s*:?-{3,}:?\s*\|\s*$/;

function indentWidth(rawIndent: string): number {
  let width = 0;
  for (const ch of rawIndent) {
    width += ch === '\t' ? 2 : 1;
  }
  return width;
}

function stripIndentColumns(line: string, columns: number): string {
  let removed = 0;
  let idx = 0;
  while (idx < line.length && removed < columns) {
    const ch = line[idx];
    if (ch === ' ') {
      removed += 1;
      idx += 1;
    } else if (ch === '\t') {
      removed += 2;
      idx += 1;
    } else {
      break;
    }
  }
  return line.slice(idx);
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim();
  const stripped = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let inCode = false;

  for (let i = 0; i < stripped.length; i += 1) {
    const ch = stripped[i];
    if (ch === '\\' && stripped[i + 1] === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === '|' && !inCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const header = lines[index];
  const sep = lines[index + 1];
  if (!header.includes('|')) return false;
  return TABLE_SEPARATOR_RE.test(sep);
}

function isBlockStarter(lines: string[], index: number): boolean {
  const line = lines[index];
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (FENCE_OPEN_RE.test(trimmed)) return true;
  if (trimmed === '$$' || (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4)) return true;
  if (HEADING_RE.test(line)) return true;
  if (HR_RE.test(line) && !BULLET_ITEM_RE.test(line)) return true;
  if (BLOCKQUOTE_RE.test(line)) return true;
  if (TASK_ITEM_RE.test(line) || BULLET_ITEM_RE.test(line) || ORDERED_ITEM_RE.test(line)) return true;
  if (isTableStart(lines, index)) return true;
  return false;
}

function parseListKind(line: string): { kind: 'task' | 'bullet' | 'ordered'; indent: number; checked?: boolean; start?: number; text: string } | null {
  const taskMatch = TASK_ITEM_RE.exec(line);
  if (taskMatch) {
    return {
      kind: 'task',
      indent: indentWidth(taskMatch[1]),
      checked: taskMatch[2].toLowerCase() === 'x',
      text: taskMatch[3],
    };
  }
  const bulletMatch = BULLET_ITEM_RE.exec(line);
  if (bulletMatch) {
    return {
      kind: 'bullet',
      indent: indentWidth(bulletMatch[1]),
      text: bulletMatch[2],
    };
  }
  const orderedMatch = ORDERED_ITEM_RE.exec(line);
  if (orderedMatch) {
    return {
      kind: 'ordered',
      indent: indentWidth(orderedMatch[1]),
      start: Number.parseInt(orderedMatch[2], 10) || 1,
      text: orderedMatch[3],
    };
  }
  return null;
}

function parseBlocks(lines: string[]): TipTapNode[] {
  const blocks: TipTapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip blank lines
    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Fenced code block (```lang or ~~~lang)
    const fenceMatch = FENCE_OPEN_RE.exec(trimmed);
    if (fenceMatch) {
      const fenceChars = fenceMatch[1];
      const fenceChar = fenceChars[0];
      const fenceLen = fenceChars.length;
      const language = fenceMatch[2].trim().split(/\s+/)[0] || null;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const candidate = lines[i].trim();
        if (
          candidate.startsWith(fenceChar.repeat(fenceLen)) &&
          new RegExp(`^${fenceChar}{${fenceLen},}$`).test(candidate)
        ) {
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      const codeText = codeLines.join('\n');
      const codeNode: TipTapNode = {
        type: 'codeBlock',
        attrs: { language },
      };
      if (codeText.length > 0) {
        codeNode.content = [createTextNode(codeText)];
      }
      blocks.push(codeNode);
      continue;
    }

    // 2. Block KaTeX math ($$...$$ single-line or multi-line)
    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
      blocks.push({
        type: 'paragraph',
        content: [createTextNode(trimmed)],
      });
      i += 1;
      continue;
    }
    if (trimmed === '$$') {
      const mathLines: string[] = [lines[i]];
      i += 1;
      while (i < lines.length) {
        mathLines.push(lines[i]);
        if (lines[i].trim() === '$$') {
          i += 1;
          break;
        }
        i += 1;
      }
      const mathContent: TipTapNode[] = [];
      mathLines.forEach((ml, idx) => {
        if (idx > 0) mathContent.push({ type: 'hardBreak' });
        if (ml.length > 0) mathContent.push(createTextNode(ml));
      });
      blocks.push({
        type: 'paragraph',
        content: mathContent,
      });
      continue;
    }

    // 3. Heading
    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].replace(/\s+#+$/, '').trim();
      const content = parseInlineMarkdown(headingText);
      blocks.push({
        type: 'heading',
        attrs: { level },
        ...(content.length > 0 ? { content } : {}),
      });
      i += 1;
      continue;
    }

    // 4. Horizontal rule
    if (HR_RE.test(line) && !BULLET_ITEM_RE.test(line)) {
      blocks.push({ type: 'horizontalRule' });
      i += 1;
      continue;
    }

    // 5. Blockquote
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const match = BLOCKQUOTE_RE.exec(lines[i]);
        if (!match) break;
        quoteLines.push(match[1]);
        i += 1;
      }
      const innerBlocks = parseBlocks(quoteLines);
      blocks.push({
        type: 'blockquote',
        content: innerBlocks.length > 0 ? innerBlocks : [createEmptyParagraph()],
      });
      continue;
    }

    // 6. GFM Table
    if (isTableStart(lines, i)) {
      const headerCells = splitTableRow(lines[i]);
      i += 2; // skip header + separator
      const rows: TipTapNode[] = [
        {
          type: 'tableRow',
          content: headerCells.map((cell) => {
            const inline = parseInlineMarkdown(cell);
            return {
              type: 'tableHeader',
              content: [{ type: 'paragraph', ...(inline.length > 0 ? { content: inline } : {}) }],
            };
          }),
        },
      ];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const bodyCells = splitTableRow(lines[i]);
        const normalized = headerCells.map((_, idx) => bodyCells[idx] ?? '');
        rows.push({
          type: 'tableRow',
          content: normalized.map((cell) => {
            const inline = parseInlineMarkdown(cell);
            return {
              type: 'tableCell',
              content: [{ type: 'paragraph', ...(inline.length > 0 ? { content: inline } : {}) }],
            };
          }),
        });
        i += 1;
      }
      blocks.push({ type: 'table', content: rows });
      continue;
    }

    // 7. Lists (task, bullet, ordered)
    const firstItem = parseListKind(line);
    if (firstItem) {
      const baseIndent = firstItem.indent;
      const listKind = firstItem.kind;
      const listStart = firstItem.start ?? 1;
      const items: TipTapNode[] = [];

      while (i < lines.length) {
        const current = parseListKind(lines[i]);
        if (!current || current.kind !== listKind || current.indent !== baseIndent) {
          break;
        }
        const itemTextLines: string[] = [current.text];
        const nestedLines: string[] = [];
        i += 1;

        while (i < lines.length) {
          const nextLine = lines[i];
          if (!nextLine.trim()) {
            // Look ahead: if followed by an indented line, keep inside this item
            if (i + 1 < lines.length && indentWidth(/^(\s*)/.exec(lines[i + 1])?.[1] ?? '') > baseIndent) {
              nestedLines.push('');
              i += 1;
              continue;
            }
            break;
          }
          const nextIndent = indentWidth(/^(\s*)/.exec(nextLine)?.[1] ?? '');
          const nextList = parseListKind(nextLine);
          if (nextList && nextList.indent === baseIndent) {
            break;
          }
          if (nextIndent > baseIndent) {
            nestedLines.push(stripIndentColumns(nextLine, baseIndent + 2));
            i += 1;
            continue;
          }
          break;
        }

        const inlineContent = parseInlineMarkdown(itemTextLines.join(' '));
        const itemChildren: TipTapNode[] = [
          {
            type: 'paragraph',
            ...(inlineContent.length > 0 ? { content: inlineContent } : {}),
          },
        ];
        if (nestedLines.some((nl) => nl.trim().length > 0)) {
          itemChildren.push(...parseBlocks(nestedLines));
        }

        if (listKind === 'task') {
          items.push({
            type: 'taskItem',
            attrs: { checked: Boolean(current.checked) },
            content: itemChildren,
          });
        } else {
          items.push({
            type: 'listItem',
            content: itemChildren,
          });
        }
      }

      if (listKind === 'task') {
        blocks.push({ type: 'taskList', content: items });
      } else if (listKind === 'ordered') {
        blocks.push({
          type: 'orderedList',
          ...(listStart !== 1 ? { attrs: { start: listStart } } : {}),
          content: items,
        });
      } else {
        blocks.push({ type: 'bulletList', content: items });
      }
      continue;
    }

    // 8. Paragraph (collect until blank line or block starter)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length && !isBlockStarter(lines, i)) {
      paraLines.push(lines[i]);
      i += 1;
    }

    const paraContent: TipTapNode[] = [];
    paraLines.forEach((pl, idx) => {
      const hasHardBreak = pl.endsWith('  ') || pl.endsWith('\\');
      const cleaned = pl.endsWith('\\')
        ? pl.slice(0, -1)
        : pl.endsWith('  ')
          ? pl.slice(0, -2)
          : pl;
      const inline = parseInlineMarkdown(cleaned);
      paraContent.push(...inline);
      if (idx < paraLines.length - 1) {
        if (hasHardBreak) {
          paraContent.push({ type: 'hardBreak' });
        } else {
          appendText(paraContent, ' ');
        }
      }
    });

    blocks.push({
      type: 'paragraph',
      ...(paraContent.length > 0 ? { content: paraContent } : {}),
    });
  }

  return blocks;
}

export function markdownToTipTapDoc(markdown: string): TipTapDoc {
  const normalized = normalizeLineEndings(markdown ?? '');
  if (!normalized.trim()) {
    return {
      type: 'doc',
      content: [createEmptyParagraph()],
    };
  }
  const blocks = parseBlocks(normalized.split('\n'));
  return {
    type: 'doc',
    content: blocks.length > 0 ? blocks : [createEmptyParagraph()],
  };
}

// ─── Serializer (TipTap JSON -> Markdown) ─────────────────────────────────────

function serializeCodeMark(text: string): string {
  const backtickRuns = text.match(/`+/g);
  const maxRun = backtickRuns ? Math.max(...backtickRuns.map((r) => r.length)) : 0;
  const fence = '`'.repeat(maxRun + 1);
  const needsPadding = text.startsWith('`') || text.endsWith('`');
  return needsPadding ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

function serializeTextNode(node: TipTapNode): string {
  let out = node.text ?? '';
  const marks = node.marks ?? [];
  if (marks.length === 0) return out;

  // Apply code mark innermost
  const hasCode = marks.some((m) => m.type === 'code');
  if (hasCode) {
    out = serializeCodeMark(out);
  }

  // Apply emphasis marks (skip any unsupported HTML-only marks like underline)
  const hasBold = marks.some((m) => m.type === 'bold');
  const hasItalic = marks.some((m) => m.type === 'italic');
  const hasStrike = marks.some((m) => m.type === 'strike');
  const linkMark = marks.find((m) => m.type === 'link');

  if (hasBold && hasItalic) {
    out = `***${out}***`;
  } else if (hasBold) {
    out = `**${out}**`;
  } else if (hasItalic) {
    out = `*${out}*`;
  }

  if (hasStrike) {
    out = `~~${out}~~`;
  }

  if (linkMark && typeof linkMark.attrs?.href === 'string' && linkMark.attrs.href.trim()) {
    out = `[${out}](${linkMark.attrs.href.trim()})`;
  }

  return out;
}

function isMathBlockParagraph(nodes: TipTapNode[]): boolean {
  if (nodes.length === 0) return false;
  const firstText = nodes.find((n) => n.type === 'text')?.text?.trim();
  const lastText = [...nodes].reverse().find((n) => n.type === 'text')?.text?.trim();
  return firstText === '$$' && lastText === '$$';
}

function serializeInlineNodes(nodes: TipTapNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return '';
  const mathBlock = isMathBlockParagraph(nodes);

  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return serializeTextNode(node);
        case 'hardBreak':
          return mathBlock ? '\n' : '  \n';
        case 'image': {
          const src = typeof node.attrs?.src === 'string' ? node.attrs.src : '';
          if (!src) return '';
          const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt : '';
          const title = typeof node.attrs?.title === 'string' && node.attrs.title.trim()
            ? ` "${node.attrs.title.trim()}"`
            : '';
          return `![${alt}](${src}${title})`;
        }
        default:
          return node.content ? serializeInlineNodes(node.content) : '';
      }
    })
    .join('');
}

function serializeListItem(item: TipTapNode, prefix: string, indent: string): string {
  const children = item.content ?? [];
  if (children.length === 0) return `${indent}${prefix}`.trimEnd();

  const lines: string[] = [];
  children.forEach((child, idx) => {
    if (idx === 0 && child.type === 'paragraph') {
      const text = serializeInlineNodes(child.content);
      lines.push(`${indent}${prefix}${text}`);
    } else if (
      child.type === 'bulletList' ||
      child.type === 'orderedList' ||
      child.type === 'taskList'
    ) {
      lines.push(serializeBlock(child, `${indent}  `));
    } else {
      const nested = serializeBlock(child, '');
      const padded = nested
        .split('\n')
        .map((l) => (l ? `${indent}  ${l}` : ''))
        .join('\n');
      lines.push(idx === 0 ? `${indent}${prefix}${nested}` : padded);
    }
  });

  return lines.join('\n');
}

function serializeTable(node: TipTapNode): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';

  const matrix: string[][] = rows.map((row) =>
    (row.content ?? []).map((cell) => {
      const cellText = (cell.content ?? [])
        .map((child) => serializeInlineNodes(child.content))
        .join(' ')
        .replace(/\|/g, '\\|')
        .replace(/\n/g, ' ')
        .trim();
      return cellText;
    }),
  );

  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const normalizeRow = (row: string[]) =>
    Array.from({ length: colCount }, (_, idx) => row[idx] ?? '');

  const header = normalizeRow(matrix[0]);
  const separator = Array.from({ length: colCount }, () => '---');
  const body = matrix.slice(1).map(normalizeRow);

  const formatRow = (cols: string[]) => `| ${cols.join(' | ')} |`;
  return [formatRow(header), formatRow(separator), ...body.map(formatRow)].join('\n');
}

function serializeBlock(node: TipTapNode, listIndent = ''): string {
  switch (node.type) {
    case 'paragraph':
      return serializeInlineNodes(node.content);

    case 'heading': {
      const rawLevel = typeof node.attrs?.level === 'number' ? node.attrs.level : 1;
      const level = Math.max(1, Math.min(6, rawLevel));
      const content = serializeInlineNodes(node.content);
      return `${'#'.repeat(level)} ${content}`.trimEnd();
    }

    case 'horizontalRule':
      return '---';

    case 'blockquote': {
      const inner = (node.content ?? [])
        .map((child) => serializeBlock(child))
        .join('\n\n');
      return inner
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
    }

    case 'codeBlock': {
      const lang = typeof node.attrs?.language === 'string' ? node.attrs.language.trim() : '';
      const code = (node.content ?? []).map((n) => n.text ?? '').join('');
      const backtickRuns = code.match(/`{3,}/g);
      const maxRun = backtickRuns ? Math.max(...backtickRuns.map((r) => r.length)) : 0;
      const fence = '`'.repeat(Math.max(3, maxRun + 1));
      return `${fence}${lang}\n${code}\n${fence}`;
    }

    case 'bulletList':
      return (node.content ?? [])
        .map((item) => serializeListItem(item, '- ', listIndent))
        .join('\n');

    case 'orderedList': {
      const start = typeof node.attrs?.start === 'number' && node.attrs.start > 0
        ? node.attrs.start
        : 1;
      return (node.content ?? [])
        .map((item, idx) => serializeListItem(item, `${start + idx}. `, listIndent))
        .join('\n');
    }

    case 'taskList':
      return (node.content ?? [])
        .map((item) => {
          const checked = Boolean(item.attrs?.checked);
          return serializeListItem(item, checked ? '- [x] ' : '- [ ] ', listIndent);
        })
        .join('\n');

    case 'table':
      return serializeTable(node);

    case 'image':
      return serializeInlineNodes([node]);

    default:
      return node.content ? node.content.map((c) => serializeBlock(c, listIndent)).join('\n\n') : '';
  }
}

export function tipTapDocToMarkdown(doc: TipTapDoc | TipTapNode): string {
  const blocks = doc.content ?? [];
  if (blocks.length === 0) return '';

  // Single empty paragraph -> empty document string
  if (
    blocks.length === 1 &&
    blocks[0].type === 'paragraph' &&
    (!blocks[0].content || blocks[0].content.length === 0)
  ) {
    return '';
  }

  return blocks
    .map((block) => serializeBlock(block))
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}
