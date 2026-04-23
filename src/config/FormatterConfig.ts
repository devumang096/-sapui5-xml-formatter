/**
 * Reads formatter configuration from:
 * 1. VSCode workspace settings  (highest priority)
 * 2. .editorconfig
 * 3. .prettierrc / .prettierrc.json
 * 4. Built-in defaults
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

import { XmlFormatOptions } from '../formatter/DocumentFormatter';

const DEFAULTS: XmlFormatOptions = {
  printWidth: 100,
  tabWidth: 2,
  attributeIndent: 4,
  multipartAlwaysMultiline: true,
  mediumAlwaysMultiline: false,
  endOfLine: 'lf',
  reformatTags: false,
};

// ─── Editorconfig reader (minimal) ───────────────────────────────────────────

function readEditorConfig(filePath: string): Partial<XmlFormatOptions> {
  const result: Partial<XmlFormatOptions> = {};
  const dir = path.dirname(filePath);
  let current = dir;

  for (let i = 0; i < 10; i++) {
    const ecPath = path.join(current, '.editorconfig');
    if (fs.existsSync(ecPath)) {
      const content = fs.readFileSync(ecPath, 'utf8');
      const lines = content.split(/\r?\n/);
      let inXmlSection = false;
      let inRootSection = false;

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('[')) {
          const section = trimmed.slice(1, trimmed.indexOf(']'));
          inXmlSection = section === '*.xml' || section === '*';
          inRootSection = section === '*';
          void inRootSection;
          continue;
        }
        if (!inXmlSection) continue;

        const [key, ...rest] = trimmed.split('=');
        const val = rest.join('=').trim();
        const k = key.trim().toLowerCase();

        if (k === 'indent_size' && /^\d+$/.test(val)) {
          result.tabWidth = parseInt(val, 10);
        }
        if (k === 'end_of_line') {
          result.endOfLine = val === 'crlf' ? 'crlf' : 'lf';
        }
        if (k === 'max_line_length' && /^\d+$/.test(val)) {
          result.printWidth = parseInt(val, 10);
        }
      }
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return result;
}

// ─── Prettierrc reader ────────────────────────────────────────────────────────

function readPrettierRc(filePath: string): Partial<XmlFormatOptions> {
  const result: Partial<XmlFormatOptions> = {};
  const dir = path.dirname(filePath);
  let current = dir;

  for (let i = 0; i < 10; i++) {
    for (const name of ['.prettierrc', '.prettierrc.json', 'prettier.config.json']) {
      const p = path.join(current, name);
      if (fs.existsSync(p)) {
        try {
          const json = JSON.parse(fs.readFileSync(p, 'utf8'));
          if (typeof json.printWidth === 'number') result.printWidth = json.printWidth;
          if (typeof json.tabWidth === 'number') result.tabWidth = json.tabWidth;
          if (json.endOfLine === 'crlf') result.endOfLine = 'crlf';
          if (json.endOfLine === 'lf') result.endOfLine = 'lf';
        } catch {
          // ignore malformed
        }
        return result;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return result;
}

// ─── Main config builder ──────────────────────────────────────────────────────

export function getFormatterConfig(document: vscode.TextDocument): XmlFormatOptions {
  const filePath = document.uri.fsPath;

  // Start with defaults
  const cfg: XmlFormatOptions = { ...DEFAULTS };

  // Layer 3: .prettierrc
  Object.assign(cfg, readPrettierRc(filePath));

  // Layer 2: .editorconfig
  Object.assign(cfg, readEditorConfig(filePath));

  // Layer 1: VSCode workspace settings (highest priority)
  const ws = vscode.workspace.getConfiguration('sapui5Formatter', document.uri);
  if (ws.has('printWidth'))              cfg.printWidth              = ws.get<number>('printWidth')!;
  if (ws.has('tabWidth'))                cfg.tabWidth                = ws.get<number>('tabWidth')!;
  if (ws.has('attributeIndent'))         cfg.attributeIndent         = ws.get<number>('attributeIndent')!;
  if (ws.has('multipartAlwaysMultiline'))cfg.multipartAlwaysMultiline= ws.get<boolean>('multipartAlwaysMultiline')!;
  if (ws.has('reformatTags'))            cfg.reformatTags            = ws.get<boolean>('reformatTags')!;
  if (ws.has('preserveExpressionBindings')) {
    // preserved via expression passthrough in parser — no extra config needed
  }

  // Detect EOL from the document itself if not set
  if (!ws.has('endOfLine')) {
    const eolEnum = document.eol;
    cfg.endOfLine = eolEnum === vscode.EndOfLine.CRLF ? 'crlf' : 'lf';
  }

  return cfg;
}
