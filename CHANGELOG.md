# Changelog

## [1.0.0] — 2026-04-23

### Added
- Binding expression formatter with recursive descent parser
- Support for `parts`, `sorter`, `parameters`, `filters` binding keys
- Expression binding passthrough (`{= ...}` preserved exactly)
- Full XML tag structure formatting (`reformatTags` mode)
- Tags with 2+ attributes wrap with first attribute on tag line
- Format on Save support via `editor.formatOnSave`
- Format Document and Format Selection providers
- Right-click context menu command
- Configurable `printWidth`, `tabWidth`, `attributeIndent`
- `.editorconfig` and `.prettierrc` integration for config resolution
