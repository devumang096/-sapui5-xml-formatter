# SAPUI5 XML Formatter

A VS Code / Cursor extension that formats SAPUI5 and OpenUI5 XML views correctly — with special intelligence for SAPUI5 binding expressions that no generic XML formatter understands.

## Features

### Binding Expression Formatting
Automatically formats complex SAPUI5 binding expressions:

**Before:**
```xml
<Label text="{ parts: [{ path: 'i18n>TITLE' }, { path: 'DataModel>/count' }], formatter: 'jQuery.sap.formatMessage' }" design="Bold" />
```

**After:**
```xml
<Label text="{
  parts: [
    { path: 'i18n>TITLE' },
    { path: 'DataModel>/count' }
  ],
  formatter: 'jQuery.sap.formatMessage'
}"
  design="Bold" />
```

### Supported Binding Patterns

| Pattern | Behaviour |
|---------|-----------|
| `{parts: [...], formatter: '...'}` | Always expanded to multi-line |
| `{path: '...', sorter: {...}}` | Expanded to multi-line |
| `{path: '...', parameters: {...}}` | Expanded to multi-line |
| `{path: '...', filters: [...]}` | Expanded to multi-line |
| `{= ${x} === 'foo' ? 'a' : 'b'}` | Preserved as-is (expression binding) |
| `{path: 'model>x', formatter: '.fn'}` | Kept inline if short enough |

### XML Tag Formatting (optional)
When `sapui5Formatter.reformatTags` is enabled, the formatter also tidies XML tag structure:

- Tags with **1 attribute** stay on one line
- Tags with **2+ attributes** wrap — first attribute stays on the tag line, remaining attributes on separate indented lines

```xml
<!-- Before -->
<FlexBox          class="sapUiTinyMarginBottom" direction="Column" visible="true">

<!-- After -->
<FlexBox class="sapUiTinyMarginBottom"
  direction="Column"
  visible="true">
```

## Usage

The extension registers as a document formatter for XML files. Use it via:

- **Format on Save** — enable `editor.formatOnSave` in your workspace settings
- **Format Document** — `Shift+Alt+F`
- **Format Selection** — select text, then `Ctrl+K Ctrl+F`
- **Right-click menu** — `SAPUI5: Format XML Document`

## Configuration

All settings are under the `sapui5Formatter.*` namespace:

| Setting | Default | Description |
|---------|---------|-------------|
| `sapui5Formatter.printWidth` | `100` | Max line length before wrapping binding expressions |
| `sapui5Formatter.tabWidth` | `2` | Spaces per indentation level |
| `sapui5Formatter.attributeIndent` | `2` | Extra spaces to indent attributes when multi-line |
| `sapui5Formatter.multipartAlwaysMultiline` | `true` | Always expand `parts:[...]` bindings to multiple lines |
| `sapui5Formatter.reformatTags` | `false` | Also reformat XML tag structure (not just bindings) |
| `sapui5Formatter.preserveExpressionBindings` | `true` | Never reformat `{= ...}` expression bindings |

## Recommended Workspace Settings

Add to your project's `.vscode/settings.json`:

```json
{
  "[xml]": {
    "editor.defaultFormatter": "umangdevanshu.sapui5-xml-formatter",
    "editor.formatOnSave": true
  },
  "sapui5Formatter.printWidth": 100,
  "sapui5Formatter.tabWidth": 2,
  "sapui5Formatter.attributeIndent": 2,
  "sapui5Formatter.multipartAlwaysMultiline": true,
  "sapui5Formatter.reformatTags": true
}
```

## Why Not a Generic XML Formatter?

Generic XML formatters (like XML Tools) have no knowledge of SAPUI5 binding syntax. They either:
- Ignore binding content entirely, leaving messy multi-line bindings unformatted
- Try to format bindings as plain text, breaking the syntax

This extension parses binding expressions using a hand-written recursive descent parser that handles:
- Single-quoted strings (invalid JSON)
- Unquoted object keys
- Trailing commas
- Nested objects and arrays
- Expression bindings (`{= ...}`) that must never be modified

## Requirements

- VS Code 1.85.0 or higher (or any Cursor version)

## License

MIT — Copyright (c) 2026 Umang Devanshu
