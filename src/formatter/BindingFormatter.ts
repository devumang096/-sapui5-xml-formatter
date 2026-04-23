/**
 * Formats parsed SAPUI5 binding nodes back to strings.
 * Handles SIMPLE, MEDIUM, MULTIPART, EXPRESSION, NON-BINDING, and MIXED classes.
 */

import {
  BindingNode, ObjectBinding, ObjectEntry, ArrayNode,
  StringNode, IdentNode, NumberNode,
} from './BindingParser';

export interface BindingFormatOptions {
  /** Column position where the attribute name starts (used for multiline indent) */
  attrColumn: number;
  /** Spaces per indent level */
  tabWidth: number;
  /** Max line width */
  printWidth: number;
  /** Always expand parts:[...] bindings to multi-line */
  multipartAlwaysMultiline: boolean;
  /** Always expand parameters/sorter bindings to multi-line */
  mediumAlwaysMultiline: boolean;
}

// ─── Binding classification ───────────────────────────────────────────────────

type BindingClass = 'simple' | 'medium' | 'multipart' | 'expression' | 'non-binding' | 'mixed';

function classifyObject(obj: ObjectBinding): BindingClass {
  const keys = obj.entries.map(e => e.key);
  if (keys.includes('parts')) return 'multipart';
  if (keys.includes('parameters') || keys.includes('sorter') || keys.includes('filters')) return 'medium';
  return 'simple';
}

// ─── Inline renderers ─────────────────────────────────────────────────────────

function renderValueInline(node: BindingNode): string {
  switch (node.type) {
    case 'expression':
    case 'non-binding':
    case 'mixed':
      return node.raw;
    case 'string':
      return `${node.quote}${node.value}${node.quote}`;
    case 'ident':
    case 'number':
      return node.value;
    case 'array':
      return renderArrayInline(node);
    case 'object':
      return renderObjectInline(node);
  }
}

function renderObjectInline(obj: ObjectBinding): string {
  const inner = obj.entries
    .map(e => `${e.key}: ${renderValueInline(e.value)}`)
    .join(', ');
  return `{ ${inner} }`;
}

function renderArrayInline(arr: ArrayNode): string {
  const items = arr.items.map(renderValueInline).join(', ');
  return `[${items}]`;
}

// ─── Multi-line renderer ──────────────────────────────────────────────────────

/**
 * Renders a SIMPLE binding inline, falling back to multi-line if too long.
 */
function formatSimple(obj: ObjectBinding, opts: BindingFormatOptions, attrName: string): string {
  const inline = renderObjectInline(obj);
  // +2 for the surrounding double-quotes + attrName + '='
  const fullAttrLen = opts.attrColumn + attrName.length + 1 + 1 + inline.length + 1;
  if (fullAttrLen <= opts.printWidth) {
    return inline;
  }
  return formatMediumMultiline(obj, opts);
}

/**
 * Renders a MEDIUM binding (path + parameters/sorter) in multi-line form.
 */
function formatMediumMultiline(obj: ObjectBinding, opts: BindingFormatOptions): string {
  const contentIndent = ' '.repeat(opts.attrColumn + opts.tabWidth);
  const closingIndent = ' '.repeat(opts.attrColumn);

  const lines: string[] = ['{'];
  for (let i = 0; i < obj.entries.length; i++) {
    const e = obj.entries[i];
    const isLast = i === obj.entries.length - 1;
    const valStr = renderValueForMediumEntry(e.value, opts, contentIndent);
    lines.push(`${contentIndent}${e.key}: ${valStr}${isLast ? '' : ','}`);
  }
  lines.push(`${closingIndent}}`);
  return lines.join('\n');
}

/**
 * Renders a value in a MEDIUM entry — tries inline, wraps if needed.
 */
function renderValueForMediumEntry(node: BindingNode, opts: BindingFormatOptions, baseIndent: string): string {
  if (node.type === 'object') {
    const inline = renderObjectInline(node);
    if ((baseIndent.length + inline.length) <= opts.printWidth) {
      return inline;
    }
    // Expand the nested object one level deeper
    const deepIndent = baseIndent + ' '.repeat(opts.tabWidth);
    const closingIndent = baseIndent;
    const lines: string[] = ['{'];
    node.entries.forEach((e, i) => {
      const isLast = i === node.entries.length - 1;
      lines.push(`${deepIndent}${e.key}: ${renderValueInline(e.value)}${isLast ? '' : ','}`);
    });
    lines.push(`${closingIndent}}`);
    return lines.join('\n');
  }
  if (node.type === 'array') {
    return renderArrayInline(node);
  }
  return renderValueInline(node);
}

/**
 * Renders a MULTIPART binding in multi-line form:
 * {
 *     parts: [
 *         { path: '...' },
 *         { path: '...' }
 *     ],
 *     formatter: '...'
 * }
 */
function formatMultipart(obj: ObjectBinding, opts: BindingFormatOptions): string {
  const contentIndent = ' '.repeat(opts.attrColumn + opts.tabWidth);
  const itemIndent = ' '.repeat(opts.attrColumn + opts.tabWidth * 2);
  const closingIndent = ' '.repeat(opts.attrColumn);

  const lines: string[] = ['{'];

  for (let i = 0; i < obj.entries.length; i++) {
    const e = obj.entries[i];
    const isLast = i === obj.entries.length - 1;

    if (e.key === 'parts' && e.value.type === 'array') {
      lines.push(`${contentIndent}parts: [`);
      const parts = e.value.items;
      parts.forEach((part, pi) => {
        const isLastPart = pi === parts.length - 1;
        const partStr = renderValueInline(part);
        lines.push(`${itemIndent}${partStr}${isLastPart ? '' : ','}`);
      });
      lines.push(`${contentIndent}]${isLast ? '' : ','}`);
    } else {
      const valStr = renderValueInline(e.value);
      lines.push(`${contentIndent}${e.key}: ${valStr}${isLast ? '' : ','}`);
    }
  }

  lines.push(`${closingIndent}}`);
  return lines.join('\n');
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Format a parsed binding node back to a string.
 * @param node   The parsed binding AST node
 * @param opts   Formatting options
 * @param attrName  The XML attribute name (used for line-length calculation)
 */
export function formatBinding(
  node: BindingNode,
  opts: BindingFormatOptions,
  attrName: string = '',
): string {
  switch (node.type) {
    case 'expression':
    case 'non-binding':
    case 'mixed':
      return node.raw;

    case 'string': return renderValueInline(node);
    case 'ident':  return renderValueInline(node);
    case 'number': return renderValueInline(node);
    case 'array':  return renderArrayInline(node);

    case 'object': {
      const cls = classifyObject(node);
      if (cls === 'multipart' && opts.multipartAlwaysMultiline) {
        return formatMultipart(node, opts);
      }
      if (cls === 'medium' && opts.mediumAlwaysMultiline) {
        return formatMediumMultiline(node, opts);
      }
      return formatSimple(node, opts, attrName);
    }
  }
}
