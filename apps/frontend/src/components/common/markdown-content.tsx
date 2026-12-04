"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface MarkdownContentProps {
  content: string;
  className?: string;
}

type TableAlignment = "left" | "center" | "right";

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i++;
    } else if (trimmed[i] === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function parseTableAlignments(separatorLine: string): TableAlignment[] {
  return splitTableRow(separatorLine).map((cell) => {
    const t = cell.trim();
    const startsColon = t.startsWith(":");
    const endsColon = t.endsWith(":");
    if (startsColon && endsColon) return "center";
    if (endsColon) return "right";
    return "left";
  });
}

function alignmentClass(align?: TableAlignment): string {
  if (align === "center") return "text-center";
  if (align === "right") return "text-right";
  return "text-left";
}

/**
 * Renders inline Markdown safely into React nodes:
 * - **bold** and __bold__ (protects TOEIC blanks like _____ from being matched)
 * - *italic*
 * - `inline code`
 * - <br> / <br/> line breaks
 */
function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(\*\*[^*\n]+?\*\*|__(?!_)[^_\n]+?__(?!_)|\*[^*\n]+?\*|`[^`\n]+?`|<br\s*\/?>)/gi;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-t-${tokenIdx++}`;

    if (/^<br\s*\/?>$/i.test(token)) {
      nodes.push(<br key={key} />);
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      const inner = token.slice(2, -2);
      nodes.push(
        <strong key={key} className="font-bold text-slate-950 dark:text-white">
          {renderInlineMarkdown(inner, key)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      const inner = token.slice(1, -1);
      nodes.push(
        <em key={key} className="italic">
          {renderInlineMarkdown(inner, key)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const inner = token.slice(1, -1);
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[0.9em]"
        >
          {inner}
        </code>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

const ALIGN_OPEN_REGEX =
  /^<(div|p)\s+align=["']?(left|center|right)["']?\s*>(.*)$/i;
const CENTER_OPEN_REGEX = /^<center>(.*)$/i;

function matchAlignedBlockStart(
  trimmedLine: string
): { tag: "div" | "p" | "center"; align: TableAlignment; rest: string } | null {
  const alignMatch = trimmedLine.match(ALIGN_OPEN_REGEX);
  if (alignMatch) {
    return {
      tag: alignMatch[1].toLowerCase() as "div" | "p",
      align: alignMatch[2].toLowerCase() as TableAlignment,
      rest: alignMatch[3],
    };
  }
  const centerMatch = trimmedLine.match(CENTER_OPEN_REGEX);
  if (centerMatch) {
    return {
      tag: "center",
      align: "center",
      rest: centerMatch[1],
    };
  }
  return null;
}

export function MarkdownContent({ content, className }: MarkdownContentProps) {
  if (!content) return null;

  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip blank lines
    if (trimmed === "") {
      i++;
      continue;
    }

    // 0. Aligned HTML block (<div align="center|right|left">...</div>, <p align="...">...</p>, <center>...</center>)
    const alignStart = matchAlignedBlockStart(trimmed);
    if (alignStart) {
      const closeRegex = new RegExp(`</${alignStart.tag}>`, "i");
      const innerLines: string[] = [];

      if (closeRegex.test(alignStart.rest)) {
        const beforeClose = alignStart.rest.replace(closeRegex, "").trim();
        if (beforeClose) innerLines.push(beforeClose);
        i++;
      } else {
        if (alignStart.rest.trim()) innerLines.push(alignStart.rest.trim());
        i++;
        while (i < lines.length) {
          const curLine = lines[i];
          if (closeRegex.test(curLine)) {
            const beforeClose = curLine.replace(closeRegex, "").trim();
            if (beforeClose) innerLines.push(beforeClose);
            i++;
            break;
          }
          innerLines.push(curLine);
          i++;
        }
      }

      const innerContent = innerLines.join("\n").trim();
      const key = `b-${blockIdx++}`;
      blocks.push(
        <div key={key} className={alignmentClass(alignStart.align)}>
          <MarkdownContent content={innerContent} className="space-y-1.5" />
        </div>
      );
      continue;
    }

    // 1. Horizontal rule (--- or *** on its own line; separates Part 7 double/triple passages)
    if (/^(\*{3,}|-{3,})$/.test(trimmed)) {
      blocks.push(
        <hr
          key={`b-${blockIdx++}`}
          className="my-4 border-t border-slate-200 dark:border-slate-700"
        />
      );
      i++;
      continue;
    }

    // 2. Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const key = `b-${blockIdx++}`;
      if (level === 1) {
        blocks.push(
          <h3
            key={key}
            className="text-base font-extrabold text-slate-950 dark:text-white tracking-tight"
          >
            {renderInlineMarkdown(headingText, key)}
          </h3>
        );
      } else if (level === 2) {
        blocks.push(
          <h4
            key={key}
            className="text-[15px] font-bold text-slate-900 dark:text-slate-100"
          >
            {renderInlineMarkdown(headingText, key)}
          </h4>
        );
      } else {
        blocks.push(
          <h5
            key={key}
            className="text-sm font-bold text-slate-900 dark:text-slate-100"
          >
            {renderInlineMarkdown(headingText, key)}
          </h5>
        );
      }
      i++;
      continue;
    }

    // 3. GFM Pipe Table (header line + separator line + body rows)
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      const bodyRows: string[][] = [];
      i += 2;

      while (i < lines.length) {
        const rowLine = lines[i];
        if (rowLine.trim() === "" || !rowLine.includes("|")) break;
        bodyRows.push(splitTableRow(rowLine));
        i++;
      }

      const key = `b-${blockIdx++}`;
      blocks.push(
        <div
          key={key}
          className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700"
        >
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead className="bg-slate-100/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
              <tr>
                {headers.map((header, hIdx) => (
                  <th
                    key={`${key}-h-${hIdx}`}
                    className={cn(
                      "px-3 py-2 font-bold text-slate-900 dark:text-slate-100 border-r last:border-r-0 border-slate-200 dark:border-slate-700",
                      alignmentClass(alignments[hIdx])
                    )}
                  >
                    {renderInlineMarkdown(header, `${key}-h-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-900/50">
              {bodyRows.map((cells, rIdx) => (
                <tr
                  key={`${key}-r-${rIdx}`}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={`${key}-r-${rIdx}-c-${cIdx}`}
                      className={cn(
                        "px-3 py-2 text-slate-800 dark:text-slate-200 border-r last:border-r-0 border-slate-200 dark:border-slate-700 align-top",
                        alignmentClass(alignments[cIdx])
                      )}
                    >
                      {renderInlineMarkdown(
                        cells[cIdx] ?? "",
                        `${key}-r-${rIdx}-c-${cIdx}`
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 4. Unordered List (- item or * item)
    if (/^\s*[-*•]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*[-*•]\s+/, ""));
        i++;
      }
      const key = `b-${blockIdx++}`;
      blocks.push(
        <ul key={key} className="list-disc pl-5 space-y-1">
          {listItems.map((item, liIdx) => (
            <li key={`${key}-li-${liIdx}`}>
              {renderInlineMarkdown(item, `${key}-li-${liIdx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // 5. Normal paragraph (collect consecutive lines until blank line, table, heading, hr, or list)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (curTrim === "") break;
      if (matchAlignedBlockStart(curTrim)) break;
      if (/^(\*{3,}|-{3,})$/.test(curTrim)) break;
      if (/^(#{1,3})\s+/.test(curTrim)) break;
      if (/^\s*[-*•]\s+/.test(cur)) break;
      if (
        cur.includes("|") &&
        i + 1 < lines.length &&
        isTableSeparatorLine(lines[i + 1])
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }

    const key = `b-${blockIdx++}`;
    blocks.push(
      <p key={key} className="leading-relaxed">
        {paraLines.map((pLine, pIdx) => (
          <React.Fragment key={`${key}-l-${pIdx}`}>
            {pIdx > 0 && <br />}
            {renderInlineMarkdown(pLine, `${key}-l-${pIdx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return (
    <div className={cn("space-y-3 break-words", className)}>{blocks}</div>
  );
}
