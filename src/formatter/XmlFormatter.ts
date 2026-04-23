/**
 * Formats an XML token stream back to a well-formatted string.
 * Delegates attribute binding values to BindingFormatter.
 */

import { XmlToken, XmlAttribute } from './XmlParser';
import { parseBinding } from './BindingParser';
import { formatBinding, BindingFormatOptions } from './BindingFormatter';

export interface XmlFormatOptions {
  printWidth: number;
  tabWidth: number;
  attributeIndent: number;
  multipartAlwaysMultiline: boolean;
  mediumAlwaysMultiline: boolean;
  endOfLine: 'lf' | 'crlf';
  /**
   * When false (default): only reformat binding expression values in-place;
   * XML tag structure (attribute layout, indentation) is left unchanged.
   * When true: also reformat XML tag structure (wrap/indent attributes).
   */
  reformatTags: boolean;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function formatTokens(tokens: XmlToken[], opts: XmlFormatOptions): string {
  if (!opts.reformatTags) {
    return patchBindingsOnly(tokens, opts);
  }
  const eol = opts.endOfLine === 'crlf' ? '\r\n' : '\n';
  const lines: string[] = [];
  let indentLevel = 0;

  for (const tok of tokens) {
    const indent = ' '.repeat(indentLevel * opts.tabWidth);

    switch (tok.kind) {
      case 'PI':
      case 'DOCTYPE':
        lines.push(tok.raw.trimEnd());
        break;

      case 'COMMENT':
        lines.push(...formatComment(tok.raw, indent, eol));
        break;

      case 'CDATA':
        lines.push(indent + tok.raw.trimEnd());
        break;

      case 'TEXT': {
        const trimmed = tok.raw.trim();
        if (trimmed) lines.push(indent + trimmed);
        break;
      }

      case 'CLOSE':
        indentLevel = Math.max(0, indentLevel - 1);
        lines.push(' '.repeat(indentLevel * opts.tabWidth) + `</${tok.tagName}>`);
        break;

      case 'OPEN':
      case 'SELFCLOSE': {
        const tagIndent = indent;
        const attrIndentStr = tagIndent + ' '.repeat(opts.attributeIndent);
        const attrCol = attrIndentStr.length;

        const formatted = formatTag(
          tok.tagName!,
          tok.attrs ?? [],
          tok.kind === 'SELFCLOSE',
          tagIndent,
          attrIndentStr,
          attrCol,
          opts,
          eol,
        );
        lines.push(formatted);

        if (tok.kind === 'OPEN') {
          indentLevel++;
        }
        break;
      }
    }
  }

  return lines.join(eol) + eol;
}

// ─── Patch-bindings-only mode (reformatTags: false) ─────────────────────────

/**
 * Reassembles the document preserving all whitespace/tag structure.
 * Only binding expression attribute values are reformatted.
 */
function patchBindingsOnly(tokens: XmlToken[], opts: XmlFormatOptions): string {
  const parts: string[] = [];
  let currentLineIndent = 0;

  for (const tok of tokens) {
    if (tok.kind === 'TEXT') {
      parts.push(tok.raw);
      // Track indent = length of the last line (whitespace before next tag)
      const lastNl = tok.raw.lastIndexOf('\n');
      currentLineIndent = lastNl === -1 ? tok.raw.length : tok.raw.length - lastNl - 1;
    } else if (tok.kind === 'OPEN' || tok.kind === 'SELFCLOSE') {
      const attrCol = currentLineIndent + opts.attributeIndent;
      parts.push(patchTagBindings(tok, attrCol, opts));
      currentLineIndent = 0;
    } else {
      parts.push(tok.raw);
      currentLineIndent = 0;
    }
  }

  return parts.join('');
}

/**
 * Returns the raw tag text with binding attribute values replaced by their
 * formatted versions. Everything else (whitespace, attr order) is untouched.
 */
function patchTagBindings(tok: XmlToken, attrCol: number, opts: XmlFormatOptions): string {
  let raw = tok.raw;

  for (const attr of tok.attrs ?? []) {
    const trimmed = attr.value.trim();
    if (!trimmed.startsWith('{')) continue;

    const bindingOpts: BindingFormatOptions = {
      attrColumn: attrCol,
      tabWidth: opts.tabWidth,
      printWidth: opts.printWidth,
      multipartAlwaysMultiline: opts.multipartAlwaysMultiline,
      mediumAlwaysMultiline: opts.mediumAlwaysMultiline,
    };

    const node = parseBinding(attr.value);
    const formatted = formatBinding(node, bindingOpts, attr.name);

    if (formatted !== attr.value) {
      const oldAttrStr = attr.name + '=' + attr.quote + attr.value + attr.quote;
      const newAttrStr = attr.name + '=' + attr.quote + formatted + attr.quote;
      // Replace only the first occurrence (attribute names are unique per tag)
      const idx = raw.indexOf(oldAttrStr);
      if (idx !== -1) {
        raw = raw.slice(0, idx) + newAttrStr + raw.slice(idx + oldAttrStr.length);
      }
    }
  }

  return raw;
}

// ─── Tag formatting ───────────────────────────────────────────────────────────

function formatTag(
  tagName: string,
  attrs: XmlAttribute[],
  selfClose: boolean,
  tagIndent: string,
  attrIndent: string,
  attrCol: number,
  opts: XmlFormatOptions,
  eol: string,
): string {
  const closer = selfClose ? ' />' : '>';

  if (attrs.length === 0) {
    return `${tagIndent}<${tagName}${closer}`;
  }

  // Format all attribute values first (may produce multi-line bindings)
  const formattedAttrs = attrs.map(a => ({
    name: a.name,
    formattedValue: formatAttrValue(a, attrCol, opts),
    quote: a.quote,
  }));

  // Check if any attribute value is multi-line
  const anyMultiline = formattedAttrs.some(a => a.formattedValue.includes('\n'));

  // Try single-line format only for exactly 1 attribute that fits within printWidth.
  // 2+ attributes always split to multi-line.
  if (!anyMultiline && formattedAttrs.length < 2) {
    const attrsInline = formattedAttrs
      .map(a => `${a.name}=${a.quote}${a.formattedValue}${a.quote}`)
      .join(' ');
    const singleLine = `${tagIndent}<${tagName} ${attrsInline}${closer}`;
    if (singleLine.length <= opts.printWidth) {
      return singleLine;
    }
  }

  // Multi-line: first attribute on the tag line, remaining on separate indented lines.
  const [first, ...rest] = formattedAttrs;
  const firstStr = `${first.name}=${first.quote}${first.formattedValue}${first.quote}`;
  const tagLine = `${tagIndent}<${tagName} ${firstStr}`;

  if (rest.length === 0) {
    return tagLine + (selfClose ? ' />' : '>');
  }

  const restLines = rest.map(a => {
    const attrStr = `${a.name}=${a.quote}${a.formattedValue}${a.quote}`;
    return `${attrIndent}${attrStr}`;
  });

  restLines[restLines.length - 1] += selfClose ? ' />' : '>';

  return [tagLine, ...restLines].join(eol);
}

function formatAttrValue(attr: XmlAttribute, attrCol: number, opts: XmlFormatOptions): string {
  const raw = attr.value;

  // Attributes with empty values
  if (!raw) return '';

  // Not a binding — return as-is
  if (!raw.trim().startsWith('{')) return raw;

  const bindingOpts: BindingFormatOptions = {
    attrColumn: attrCol,
    tabWidth: opts.tabWidth,
    printWidth: opts.printWidth,
    multipartAlwaysMultiline: opts.multipartAlwaysMultiline,
    mediumAlwaysMultiline: opts.mediumAlwaysMultiline,
  };

  const node = parseBinding(raw);
  return formatBinding(node, bindingOpts, attr.name);
}

// ─── Comment formatting ───────────────────────────────────────────────────────

function formatComment(raw: string, indent: string, eol: string): string[] {
  const inner = raw.slice(4, -3); // strip <!-- and -->
  const innerLines = inner.split(/\r?\n/);
  if (innerLines.length === 1) {
    // Single-line comment — preserve content exactly, just re-indent
    return [`${indent}<!--${inner}-->`];
  }
  // Multi-line comment — reformat each line
  const result = [`${indent}<!--`];
  for (const line of innerLines) {
    const t = line.trim();
    if (t) result.push(`${indent}  ${t}`);
  }
  result.push(`${indent}-->`);
  return result;
}
