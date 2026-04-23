import * as assert from 'assert';
import { formatDocument, XmlFormatOptions } from '../../src/formatter/DocumentFormatter';

const OPTS: XmlFormatOptions = {
  printWidth: 100,
  tabWidth: 2,
  attributeIndent: 4,
  multipartAlwaysMultiline: true,
  mediumAlwaysMultiline: false,
  endOfLine: 'lf',
  reformatTags: false,
};

function fmt(src: string, opts: Partial<XmlFormatOptions> = {}): string {
  return formatDocument(src, { ...OPTS, ...opts });
}

suite('DocumentFormatter — binding-only formatting', () => {

  // ── Non-binding content is never changed ─────────────────────────────────

  test('plain XML with no bindings is returned unchanged', () => {
    const src = '<Button text="Click me" enabled="true" />\n';
    assert.strictEqual(fmt(src), src);
  });

  test('tag indentation is never changed', () => {
    const src = '   <Button text="Go" />\n';
    assert.strictEqual(fmt(src), src);
  });

  test('comment is returned unchanged', () => {
    const src = '<!-- my comment -->\n<Button text="Go" />\n';
    assert.strictEqual(fmt(src), src);
  });

  test('PI is returned unchanged', () => {
    const src = '<?xml version="1.0"?>\n<root/>\n';
    assert.strictEqual(fmt(src), src);
  });

  test('closing tag is returned unchanged', () => {
    const src = '<VBox>\n  <Text text="hi"/>\n</VBox>\n';
    assert.strictEqual(fmt(src), src);
  });

  // ── Expression bindings are never changed ─────────────────────────────────

  test('expression binding {= ...} is preserved exactly', () => {
    const src = '<Text visible=\'{= ${model>x} === "foo"}\' />\n';
    assert.strictEqual(fmt(src), src);
  });

  test('expression binding with &amp;&amp; is preserved', () => {
    const src = '<Icon visible="{= ${a} &amp;&amp; ${b}}" />\n';
    assert.strictEqual(fmt(src), src);
  });

  // ── Simple bindings ────────────────────────────────────────────────────────

  test('simple inline binding is kept inline when it fits', () => {
    const src = '<Text text="{path: \'model>name\'}" />\n';
    const result = fmt(src);
    assert.ok(!result.includes('\n    '), 'Should not expand simple binding');
    assert.ok(result.includes("path: 'model>name'"));
  });

  test('simple binding preserves single quotes', () => {
    const src = "<Text text=\"{path: 'model>name', formatter: '.fmt'}\" />\n";
    const result = fmt(src);
    assert.ok(result.includes("'model>name'"));
    assert.ok(result.includes("'.fmt'"));
  });

  // ── Multipart bindings ────────────────────────────────────────────────────

  test('multipart binding is expanded to multi-line', () => {
    const src = '<Button enabled="{parts: [{path: \'platformModel>/userData\'}, {path: \'platformModel>/actions/create\'}], formatter: \'.formatter.PermissionsFormatter.isActionPermitted\'}" />\n';
    const result = fmt(src);
    assert.ok(result.includes('parts: ['), 'Should have parts: [');
    assert.ok(result.includes('\n'), 'Should be multi-line');
    assert.ok(result.includes("{ path: 'platformModel>/userData' }"), 'Each part on own line');
  });

  test('multipart closing } aligns with attribute column', () => {
    // attribute starts at column 4 (4 spaces before 'enabled')
    const src = '    <Button\n        enabled="{parts: [{path: \'a\'}, {path: \'b\'}], formatter: \'.f\'}" />\n';
    const result = fmt(src);
    const lines = result.split('\n');
    // closing } is on the line that starts with the right indent and contains }"
    const closingLine = lines.find(l => l.includes('}\"'));
    assert.ok(closingLine !== undefined, 'Should have a closing }" line');
    // closing } should align with the attribute column (8 spaces for 'enabled' in this case)
    assert.ok(closingLine!.startsWith('        }'), 'Closing } should be at attribute column');
  });

  test('non-binding attributes alongside binding are untouched', () => {
    const src = '<Button text="Save" enabled="{parts: [{path: \'a\'}, {path: \'b\'}], formatter: \'.f\'}" icon="sap-icon://save" />\n';
    const result = fmt(src);
    assert.ok(result.includes('text="Save"'), 'text attr should be unchanged');
    assert.ok(result.includes('icon="sap-icon://save"'), 'icon attr should be unchanged');
    assert.ok(result.includes('parts: ['), 'binding should be expanded');
  });

  // ── Structure is never changed ────────────────────────────────────────────

  test('existing indentation of tags is preserved', () => {
    const src = '        <Button enabled="{parts: [{path: \'a\'}], formatter: \'.f\'}" />\n';
    const result = fmt(src);
    assert.ok(result.startsWith('        <Button'), 'Tag indent must be preserved');
  });

  test('attribute order is preserved', () => {
    const src = '<Button icon="x" text="{path: \'m>t\'}" press=".onPress" />\n';
    const result = fmt(src);
    const iconPos = result.indexOf('icon=');
    const textPos = result.indexOf('text=');
    const pressPos = result.indexOf('press=');
    assert.ok(iconPos < textPos && textPos < pressPos, 'Attribute order must be preserved');
  });

  // ── Idempotency ────────────────────────────────────────────────────────────

  test('idempotency — formatting twice gives same result', () => {
    const src = '<Button\n    enabled="{parts: [{path: \'platformModel>/userData\'}, {path: \'platformModel>/actions/create\'}], formatter: \'.f\'}"\n    text="Save" />\n';
    const pass1 = fmt(src);
    const pass2 = fmt(pass1);
    assert.strictEqual(pass1, pass2, 'Second pass must produce identical output');
  });
});
