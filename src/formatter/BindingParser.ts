/**
 * Hand-written recursive descent parser for SAPUI5 binding expressions.
 * SAPUI5 bindings are NOT valid JSON: they use single quotes, unquoted keys,
 * trailing commas, and can be deeply nested.
 */

// ─── Token Types ─────────────────────────────────────────────────────────────

export type TokenKind =
  | 'LBRACE' | 'RBRACE'
  | 'LBRACKET' | 'RBRACKET'
  | 'COLON' | 'COMMA'
  | 'STRING' | 'IDENT' | 'NUMBER' | 'BOOL'
  | 'EOF';

export interface Token {
  kind: TokenKind;
  value: string;
  pos: number;
}

// ─── AST Node Types ───────────────────────────────────────────────────────────

export type BindingNode =
  | ExpressionBinding
  | NonBinding
  | ObjectBinding
  | ArrayNode
  | StringNode
  | IdentNode
  | NumberNode
  | MixedBinding;

export interface ExpressionBinding {
  type: 'expression';
  raw: string;
}

export interface NonBinding {
  type: 'non-binding';
  raw: string;
}

export interface MixedBinding {
  type: 'mixed';
  raw: string;
}

export interface ObjectBinding {
  type: 'object';
  entries: ObjectEntry[];
}

export interface ObjectEntry {
  key: string;
  value: BindingNode;
}

export interface ArrayNode {
  type: 'array';
  items: BindingNode[];
}

export interface StringNode {
  type: 'string';
  value: string;
  quote: "'" | '"';
}

export interface IdentNode {
  type: 'ident';
  value: string;
}

export interface NumberNode {
  type: 'number';
  value: string;
}

// ─── Known SAPUI5 binding keys ────────────────────────────────────────────────

const BINDING_KEYS = new Set([
  'path', 'parts', 'formatter', 'parameters', 'sorter', 'filters',
  'type', 'mode', 'length', 'startIndex', 'suspended', 'templateShareable',
  'groupId', 'events', 'targetType', 'value', 'operationMode',
]);

// ─── Lexer ────────────────────────────────────────────────────────────────────

class Lexer {
  private pos = 0;

  constructor(private src: string) {}

  private skipWS(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos])) {
      this.pos++;
    }
  }

  private readString(): Token {
    const start = this.pos;
    const quote = this.src[this.pos] as "'" | '"';
    this.pos++; // consume opening quote
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === '\\') {
        this.pos += 2; // skip escaped char
        continue;
      }
      if (ch === quote) {
        this.pos++;
        break;
      }
      this.pos++;
    }
    return { kind: 'STRING', value: this.src.slice(start, this.pos), pos: start };
  }

  private readIdentOrKeyword(): Token {
    const start = this.pos;
    while (this.pos < this.src.length && /[\w$]/.test(this.src[this.pos])) {
      this.pos++;
    }
    const value = this.src.slice(start, this.pos);
    if (value === 'true' || value === 'false' || value === 'null' || value === 'undefined') {
      return { kind: 'BOOL', value, pos: start };
    }
    return { kind: 'IDENT', value, pos: start };
  }

  private readNumber(): Token {
    const start = this.pos;
    if (this.src[this.pos] === '-') this.pos++;
    while (this.pos < this.src.length && /[\d.]/.test(this.src[this.pos])) {
      this.pos++;
    }
    return { kind: 'NUMBER', value: this.src.slice(start, this.pos), pos: start };
  }

  next(): Token {
    this.skipWS();
    if (this.pos >= this.src.length) {
      return { kind: 'EOF', value: '', pos: this.pos };
    }
    const ch = this.src[this.pos];
    const pos = this.pos;

    if (ch === '{') { this.pos++; return { kind: 'LBRACE', value: '{', pos }; }
    if (ch === '}') { this.pos++; return { kind: 'RBRACE', value: '}', pos }; }
    if (ch === '[') { this.pos++; return { kind: 'LBRACKET', value: '[', pos }; }
    if (ch === ']') { this.pos++; return { kind: 'RBRACKET', value: ']', pos }; }
    if (ch === ':') { this.pos++; return { kind: 'COLON', value: ':', pos }; }
    if (ch === ',') { this.pos++; return { kind: 'COMMA', value: ',', pos }; }
    if (ch === "'" || ch === '"') return this.readString();
    if (/[a-zA-Z_$]/.test(ch)) return this.readIdentOrKeyword();
    if (/\d/.test(ch) || (ch === '-' && /\d/.test(this.src[this.pos + 1] ?? ''))) return this.readNumber();

    // Unknown character — skip it
    this.pos++;
    return this.next();
  }

  peek(): Token {
    const saved = this.pos;
    const tok = this.next();
    this.pos = saved;
    return tok;
  }

  getPos(): number { return this.pos; }
}

// ─── Parser ───────────────────────────────────────────────────────────────────

class Parser {
  private current: Token;

  constructor(private lexer: Lexer) {
    this.current = this.lexer.next();
  }

  private consume(kind?: TokenKind): Token {
    const tok = this.current;
    if (kind && tok.kind !== kind) {
      throw new Error(`Expected ${kind} but got ${tok.kind} ("${tok.value}") at pos ${tok.pos}`);
    }
    this.current = this.lexer.next();
    return tok;
  }

  parseObject(): ObjectBinding {
    this.consume('LBRACE');
    const entries: ObjectEntry[] = [];

    while (this.current.kind !== 'RBRACE' && this.current.kind !== 'EOF') {
      // Skip stray commas
      if (this.current.kind === 'COMMA') { this.consume('COMMA'); continue; }

      const keyTok = this.current;
      if (keyTok.kind !== 'STRING' && keyTok.kind !== 'IDENT') break;
      this.consume();

      // Key value: strip surrounding quotes for STRING tokens
      const key = keyTok.kind === 'STRING'
        ? keyTok.value.slice(1, -1)
        : keyTok.value;

      if (this.current.kind !== 'COLON') break;
      this.consume('COLON');

      const value = this.parseValue();
      entries.push({ key, value });

      if ((this.current as Token).kind === 'COMMA') this.consume('COMMA');
    }

    if ((this.current as Token).kind === 'RBRACE') this.consume('RBRACE');
    return { type: 'object', entries };
  }

  private parseArray(): ArrayNode {
    this.consume('LBRACKET');
    const items: BindingNode[] = [];

    while (this.current.kind !== 'RBRACKET' && this.current.kind !== 'EOF') {
      if (this.current.kind === 'COMMA') { this.consume('COMMA'); continue; }
      items.push(this.parseValue());
      if ((this.current as Token).kind === 'COMMA') this.consume('COMMA');
    }

    if ((this.current as Token).kind === 'RBRACKET') this.consume('RBRACKET');
    return { type: 'array', items };
  }

  parseValue(): BindingNode {
    const tok = this.current;
    if (tok.kind === 'LBRACE') return this.parseObject();
    if (tok.kind === 'LBRACKET') return this.parseArray();
    if (tok.kind === 'STRING') {
      this.consume();
      const inner = tok.value.slice(1, -1);
      const quote = tok.value[0] as "'" | '"';
      return { type: 'string', value: inner, quote };
    }
    if (tok.kind === 'IDENT' || tok.kind === 'BOOL') {
      this.consume();
      return { type: 'ident', value: tok.value };
    }
    if (tok.kind === 'NUMBER') {
      this.consume();
      return { type: 'number', value: tok.value };
    }
    // Fallback
    this.consume();
    return { type: 'ident', value: tok.value };
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Parse a SAPUI5 binding expression (the raw string inside XML attribute quotes).
 * Returns the parsed AST or a preservation node if the value should not be reformatted.
 */
export function parseBinding(raw: string): BindingNode {
  const trimmed = raw.trim();

  // Expression binding: {= ...} or {:= ...} — never reformat
  if (/^\{[=:]/.test(trimmed)) {
    return { type: 'expression', raw };
  }

  // Mixed value: text that contains a binding fragment but isn't purely a binding
  // e.g. "Hello {model>name}" or "Count: {model>count}"
  if (!trimmed.startsWith('{')) {
    return { type: 'mixed', raw };
  }

  // Try to parse as a binding object
  try {
    const lexer = new Lexer(trimmed);
    const parser = new Parser(lexer);
    const obj = parser.parseObject();

    // Non-binding heuristic: object with no recognised binding keys
    if (!obj.entries.some(e => BINDING_KEYS.has(e.key))) {
      return { type: 'non-binding', raw };
    }

    return obj;
  } catch {
    // Parse error — preserve as-is
    return { type: 'non-binding', raw };
  }
}

/**
 * Returns true if the attribute value looks like it contains a SAPUI5 binding.
 */
export function isBindingValue(value: string): boolean {
  const t = value.trim();
  return t.startsWith('{');
}
