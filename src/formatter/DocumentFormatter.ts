/**
 * Formats ONLY SAPUI5 binding expressions inside XML attribute values.
 * Everything else (tag structure, indentation, whitespace) is left completely unchanged.
 */

import { parseBinding } from './BindingParser';
import { formatBinding, BindingFormatOptions } from './BindingFormatter';

export interface XmlFormatOptions {
  printWidth: number;
  tabWidth: number;
  attributeIndent: number;      // kept for config compatibility, not used here
  multipartAlwaysMultiline: boolean;
  mediumAlwaysMultiline: boolean;
  endOfLine: 'lf' | 'crlf';
  /** Unused in this implementation; kept for config API parity with XmlFormatter. */
  reformatTags?: boolean;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Scan the XML source and reformat only the binding expression values.
 * All other content (tags, indentation, attribute order, whitespace) is preserved.
 */
export function formatDocument(source: string, opts: XmlFormatOptions): string {
  let result = '';
  let i = 0;

  while (i < source.length) {
    // ── Anything that's not a '<' passes through unchanged ──
    if (source[i] !== '<') {
      result += source[i++];
      continue;
    }

    // ── Comments: copy verbatim ──
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      const closeEnd = end === -1 ? source.length : end + 3;
      result += source.slice(i, closeEnd);
      i = closeEnd;
      continue;
    }

    // ── CDATA: copy verbatim ──
    if (source.startsWith('<![CDATA[', i)) {
      const end = source.indexOf(']]>', i + 9);
      const closeEnd = end === -1 ? source.length : end + 3;
      result += source.slice(i, closeEnd);
      i = closeEnd;
      continue;
    }

    // ── PI / DOCTYPE / closing tags: copy verbatim ──
    if (source.startsWith('<?', i) || source.startsWith('</', i) || source.startsWith('<!', i)) {
      const end = source.indexOf('>', i);
      const closeEnd = end === -1 ? source.length : end + 1;
      result += source.slice(i, closeEnd);
      i = closeEnd;
      continue;
    }

    // ── Opening / self-closing tag: copy tag name verbatim, process attributes ──
    result += source[i++]; // '<'

    // Copy tag name
    while (i < source.length && !/[\s/>]/.test(source[i])) {
      result += source[i++];
    }

    // Process attributes until end of tag
    while (i < source.length && source[i] !== '>' && !source.startsWith('/>', i)) {
      if (source[i] === '"' || source[i] === "'") {
        const quote = source[i] as '"' | "'";
        result += quote;
        i++; // consume opening quote

        // Use the line's leading whitespace as the base indent for binding content.
        // This keeps multiline bindings visually aligned with their enclosing tag,
        // avoiding extreme indentation for deeply-nested elements.
        const attrColumn = getLineIndent(result);

        // Read raw attribute value (brace-depth-aware so > inside bindings is safe)
        const valStart = i;
        let braceDepth = 0;
        while (i < source.length) {
          const ch = source[i];
          if (ch === '{') braceDepth++;
          else if (ch === '}') braceDepth--;
          else if (ch === quote && braceDepth <= 0) break;
          i++;
        }
        const rawValue = source.slice(valStart, i);
        if (i < source.length) i++; // consume closing quote

        // Only reformat if ALL of these are true:
        //  1. Value starts with { (it's a binding expression)
        //  2. It contains a 'parts', 'sorter', 'parameters', or 'filters' key —
        //     simple path/formatter and expression bindings are left unchanged
        //  3. No other attributes follow on the same line after this attribute's
        //     closing quote — expanding would visually shift them onto new lines.
        //     For already-multiline bindings, this checks the line the closing } is on.
        const isBinding = rawValue.trim().startsWith('{');
        const hasComplexKey = isBinding && /\b(parts|sorter|parameters|filters)\s*:/.test(rawValue);
        const nlPos = source.indexOf('\n', i);
        const lineEnd = nlPos === -1 ? source.length : nlPos;
        const afterQuote = source.slice(i, lineEnd).replace(/\r$/, '');
        const isLastOnLine = afterQuote.replace(/\s*\/?>\s*$/, '').trim().length === 0;
        if (isBinding && hasComplexKey && isLastOnLine) {
          const bindingOpts: BindingFormatOptions = {
            attrColumn,
            tabWidth: opts.tabWidth,
            printWidth: opts.printWidth,
            multipartAlwaysMultiline: opts.multipartAlwaysMultiline,
            mediumAlwaysMultiline: opts.mediumAlwaysMultiline,
          };
          const node = parseBinding(rawValue);
          result += formatBinding(node, bindingOpts, '');
        } else {
          result += rawValue;
        }

        result += quote;
      } else {
        result += source[i++];
      }
    }

    // Copy closing > or />
    if (source.startsWith('/>', i)) {
      result += '/>';
      i += 2;
    } else if (i < source.length && source[i] === '>') {
      result += '>';
      i++;
    }
  }

  return result;
}

/**
 * Format a substring of the document (range formatting).
 * Applies binding-only formatting to the full document and returns
 * the lines that correspond to the selected range.
 */
export function formatRange(
  source: string,
  startOffset: number,
  endOffset: number,
  opts: XmlFormatOptions,
): string {
  const fullFormatted = formatDocument(source, opts);
  const eol = opts.endOfLine === 'crlf' ? '\r\n' : '\n';

  const startLine = source.slice(0, startOffset).split(/\r?\n/).length - 1;
  const endLine   = source.slice(0, endOffset).split(/\r?\n/).length - 1;

  const formattedLines = fullFormatted.split(eol);
  return formattedLines.slice(startLine, endLine + 1).join(eol);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Returns the number of leading spaces on the current line in the result built so far.
 * Used as the base indent level for multiline binding content, so bindings stay
 * visually aligned with the tag — not the attribute column (which can be very deep).
 *
 * Example: result ends with `\n        <Button enabled="`
 *          → last line is `        <Button enabled="`
 *          → leading spaces = 8  → returns 8
 */
function getLineIndent(resultSoFar: string): number {
  const lastNewline = resultSoFar.lastIndexOf('\n');
  const lastLine = lastNewline === -1 ? resultSoFar : resultSoFar.slice(lastNewline + 1);
  let count = 0;
  while (count < lastLine.length && (lastLine[count] === ' ' || lastLine[count] === '\t')) {
    count++;
  }
  return count;
}
