import * as assert from 'assert';
import { parseBinding } from '../../src/formatter/BindingParser';
import { formatBinding, BindingFormatOptions } from '../../src/formatter/BindingFormatter';

const DEFAULT_OPTS: BindingFormatOptions = {
  attrColumn: 4,
  tabWidth: 4,
  printWidth: 100,
  multipartAlwaysMultiline: true,
  mediumAlwaysMultiline: false,
};

function fmt(raw: string, opts: Partial<BindingFormatOptions> = {}, attrName = 'text'): string {
  const node = parseBinding(raw);
  return formatBinding(node, { ...DEFAULT_OPTS, ...opts }, attrName);
}

suite('BindingParser + BindingFormatter', () => {

  // ─── Expression bindings ────────────────────────────────────────────────────

  test('expression binding preserved as-is', () => {
    const raw = "{= ${model>value} === 'foo' ? 'a' : 'b'}";
    assert.strictEqual(fmt(raw), raw);
  });

  test('expression binding with &amp;&amp; preserved', () => {
    const raw = "{= ${a} &amp;&amp; ${b}}";
    assert.strictEqual(fmt(raw), raw);
  });

  test(':= expression binding preserved', () => {
    const raw = '{:= someExpr}';
    assert.strictEqual(fmt(raw), raw);
  });

  // ─── Non-binding objects ────────────────────────────────────────────────────

  test('core:require non-binding preserved', () => {
    const raw = "{ Constants: 'sap.custom.Constants', Fmt: 'sap.custom.Formatter' }";
    assert.strictEqual(fmt(raw), raw);
  });

  // ─── Simple bindings ────────────────────────────────────────────────────────

  test('simple path binding — fits on one line', () => {
    const raw = "{path: 'model>value'}";
    const result = fmt(raw, { attrColumn: 4, printWidth: 100 }, 'text');
    assert.ok(!result.includes('\n'), 'Should be single-line');
    assert.ok(result.includes("path: 'model>value'"));
  });

  test('simple path with formatter — fits inline', () => {
    const raw = "{path: 'model>x', formatter: '.fmt'}";
    const result = fmt(raw, { printWidth: 100 });
    assert.ok(!result.includes('\n'));
  });

  test('simple binding too long — expands to multiline', () => {
    const raw = "{path: 'someVeryLongModel>someVeryLongPropertyPath', formatter: '.someVeryLongFormatterName'}";
    const result = fmt(raw, { attrColumn: 60, printWidth: 100 });
    assert.ok(result.includes('\n'), 'Should expand to multi-line');
  });

  // ─── Multipart bindings ─────────────────────────────────────────────────────

  test('multipart binding — always multiline', () => {
    const raw = "{parts: [{path: 'model>a'}, {path: 'model>b'}], formatter: '.myFmt'}";
    const result = fmt(raw, { multipartAlwaysMultiline: true });
    assert.ok(result.includes('\n'), 'Multipart should be multi-line');
    assert.ok(result.includes('parts: ['));
    assert.ok(result.includes("formatter: '.myFmt'"));
  });

  test('multipart parts items are on separate lines', () => {
    const raw = "{parts: [{path: 'platformModel>/userData'}, {path: 'platformModel>/applications/hrdg_v3'}], formatter: '.formatter.PermissionsFormatter.isActionPermitted'}";
    const result = fmt(raw, { attrColumn: 4, tabWidth: 4, multipartAlwaysMultiline: true });
    const lines = result.split('\n');
    const partLines = lines.filter(l => l.includes("path: 'platformModel>"));
    assert.strictEqual(partLines.length, 2, 'Each part should be on its own line');
  });

  test('multipart closing brace at attrColumn indent', () => {
    const raw = "{parts: [{path: 'a'}, {path: 'b'}], formatter: '.f'}";
    const result = fmt(raw, { attrColumn: 8, tabWidth: 4 });
    const lastLine = result.split('\n').at(-1)!;
    assert.strictEqual(lastLine, ' '.repeat(8) + '}');
  });

  // ─── Medium bindings ────────────────────────────────────────────────────────

  test('medium binding with parameters — expands when mediumAlwaysMultiline', () => {
    const raw = "{path: 'model>items', parameters: {expand: 'toDetails'}}";
    const result = fmt(raw, { mediumAlwaysMultiline: true });
    assert.ok(result.includes('\n'));
    assert.ok(result.includes('parameters:'));
  });

  // ─── Mixed values ───────────────────────────────────────────────────────────

  test('mixed text+binding preserved', () => {
    const raw = "Hello {model>name}";
    assert.strictEqual(fmt(raw), raw);
  });

  // ─── Idempotency ────────────────────────────────────────────────────────────

  test('idempotency — formatting twice produces same result', () => {
    const raw = "{parts: [{path: 'a'}, {path: 'b'}], formatter: '.f'}";
    const first  = fmt(raw);
    const second = fmt(first);
    assert.strictEqual(first, second);
  });

  // ─── Single-quoted strings ──────────────────────────────────────────────────

  test('single-quoted string values are preserved with single quotes', () => {
    const raw = "{path: 'model>value', formatter: '.myFormatter'}";
    const result = fmt(raw, { printWidth: 200 });
    assert.ok(result.includes("'model>value'"));
    assert.ok(result.includes("'.myFormatter'"));
  });
});
