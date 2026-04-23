/**
 * Streaming XML tokenizer for SAPUI5 view/fragment files.
 * Produces a flat token stream — never builds a DOM.
 * Handles attributes with single-quoted values, multi-line values, and embedded bindings.
 */

// ─── Token Types ──────────────────────────────────────────────────────────────

export type XmlTokenKind =
  | 'PI'          // <?xml ...?>
  | 'DOCTYPE'     // <!DOCTYPE ...>
  | 'COMMENT'     // <!-- ... -->
  | 'CDATA'       // <![CDATA[ ... ]]>
  | 'OPEN'        // <TagName attrs...>
  | 'CLOSE'       // </TagName>
  | 'SELFCLOSE'   // <TagName attrs... />
  | 'TEXT';       // text content between tags

export interface XmlAttribute {
  name: string;
  value: string;       // raw value without surrounding quotes
  quote: '"' | "'";   // which quote character was used
}

export interface XmlToken {
  kind: XmlTokenKind;
  raw: string;           // The original text of the entire token
  tagName?: string;
  attrs?: XmlAttribute[];
  selfClose?: boolean;
}

// ─── Tokenizer ────────────────────────────────────────────────────────────────

export function tokenize(src: string): XmlToken[] {
  const tokens: XmlToken[] = [];
  let pos = 0;

  while (pos < src.length) {
    if (src[pos] !== '<') {
      // TEXT node
      const start = pos;
      while (pos < src.length && src[pos] !== '<') pos++;
      const raw = src.slice(start, pos);
      if (raw.length > 0) tokens.push({ kind: 'TEXT', raw });
      continue;
    }

    // We're at '<'
    if (src.startsWith('<!--', pos)) {
      // Comment
      const end = src.indexOf('-->', pos + 4);
      if (end === -1) {
        tokens.push({ kind: 'COMMENT', raw: src.slice(pos) });
        pos = src.length;
      } else {
        tokens.push({ kind: 'COMMENT', raw: src.slice(pos, end + 3) });
        pos = end + 3;
      }
      continue;
    }

    if (src.startsWith('<![CDATA[', pos)) {
      const end = src.indexOf(']]>', pos + 9);
      if (end === -1) {
        tokens.push({ kind: 'CDATA', raw: src.slice(pos) });
        pos = src.length;
      } else {
        tokens.push({ kind: 'CDATA', raw: src.slice(pos, end + 3) });
        pos = end + 3;
      }
      continue;
    }

    if (src.startsWith('<?', pos)) {
      const end = src.indexOf('?>', pos + 2);
      if (end === -1) {
        tokens.push({ kind: 'PI', raw: src.slice(pos) });
        pos = src.length;
      } else {
        tokens.push({ kind: 'PI', raw: src.slice(pos, end + 2) });
        pos = end + 2;
      }
      continue;
    }

    if (src.startsWith('<!DOCTYPE', pos)) {
      // DOCTYPE — scan until >
      let depth = 0;
      let i = pos;
      while (i < src.length) {
        if (src[i] === '[') depth++;
        else if (src[i] === ']') depth--;
        else if (src[i] === '>' && depth === 0) { i++; break; }
        i++;
      }
      tokens.push({ kind: 'DOCTYPE', raw: src.slice(pos, i) });
      pos = i;
      continue;
    }

    if (src.startsWith('</', pos)) {
      // Closing tag
      const end = src.indexOf('>', pos + 2);
      if (end === -1) {
        tokens.push({ kind: 'CLOSE', raw: src.slice(pos), tagName: '' });
        pos = src.length;
      } else {
        const raw = src.slice(pos, end + 1);
        const tagName = raw.slice(2, -1).trim();
        tokens.push({ kind: 'CLOSE', raw, tagName });
        pos = end + 1;
      }
      continue;
    }

    // Opening or self-closing tag
    const tagStart = pos;
    const [token, newPos] = parseOpenTag(src, pos);
    tokens.push(token);
    pos = newPos;
  }

  return tokens;
}

// ─── Open/SelfClose tag parser ────────────────────────────────────────────────

function parseOpenTag(src: string, pos: number): [XmlToken, number] {
  const start = pos;
  pos++; // skip '<'

  // Read tag name
  const nameStart = pos;
  while (pos < src.length && !/[\s/>]/.test(src[pos])) pos++;
  const tagName = src.slice(nameStart, pos);

  const attrs: XmlAttribute[] = [];

  while (pos < src.length) {
    // Skip whitespace
    while (pos < src.length && /\s/.test(src[pos])) pos++;

    if (src[pos] === '>' || src.startsWith('/>', pos)) break;

    // Read attribute name
    const attrNameStart = pos;
    while (pos < src.length && !/[\s=/>]/.test(src[pos])) pos++;
    const attrName = src.slice(attrNameStart, pos);
    if (!attrName) { pos++; continue; }

    // Skip whitespace
    while (pos < src.length && /\s/.test(src[pos])) pos++;

    if (src[pos] !== '=') {
      // Boolean attribute
      attrs.push({ name: attrName, value: '', quote: '"' });
      continue;
    }

    pos++; // skip '='

    // Skip whitespace
    while (pos < src.length && /\s/.test(src[pos])) pos++;

    const quote = src[pos] as '"' | "'";
    if (quote !== '"' && quote !== "'") {
      // Unquoted — read until whitespace or >
      const valStart = pos;
      while (pos < src.length && !/[\s/>]/.test(src[pos])) pos++;
      attrs.push({ name: attrName, value: src.slice(valStart, pos), quote: '"' });
      continue;
    }

    pos++; // skip opening quote
    const valueStart = pos;

    // Read attribute value — handle nested braces for binding expressions
    // so that a > inside a binding doesn't end the tag prematurely
    let braceDepth = 0;
    while (pos < src.length) {
      const ch = src[pos];
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth--;
      else if (ch === quote && braceDepth <= 0) break;
      pos++;
    }

    const value = src.slice(valueStart, pos);
    if (pos < src.length) pos++; // skip closing quote

    attrs.push({ name: attrName, value, quote });
  }

  let selfClose = false;
  if (src.startsWith('/>', pos)) {
    selfClose = true;
    pos += 2;
  } else if (src[pos] === '>') {
    pos++;
  }

  const raw = src.slice(start, pos);
  const kind: XmlTokenKind = selfClose ? 'SELFCLOSE' : 'OPEN';

  return [{ kind, raw, tagName, attrs, selfClose }, pos];
}
