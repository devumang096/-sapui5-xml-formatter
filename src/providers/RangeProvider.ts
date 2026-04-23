import * as vscode from 'vscode';
import { formatDocument } from '../formatter/DocumentFormatter';
import { tokenize } from '../formatter/XmlParser';
import { formatTokens } from '../formatter/XmlFormatter';
import { getFormatterConfig } from '../config/FormatterConfig';

export class SapUi5RangeFormattingProvider implements vscode.DocumentRangeFormattingEditProvider {
  provideDocumentRangeFormattingEdits(
    document: vscode.TextDocument,
    range: vscode.Range,
    _options: vscode.FormattingOptions,
    _token: vscode.CancellationToken,
  ): vscode.TextEdit[] {
    try {
      const config = getFormatterConfig(document);
      const source = document.getText();
      const formatted = config.reformatTags
        ? formatTokens(tokenize(source), { ...config, reformatTags: true })
        : formatDocument(source, config);

      const eol = config.endOfLine === 'crlf' ? '\r\n' : '\n';
      const origLines = source.split(/\r?\n/);
      const fmtLines  = formatted.split(eol);

      const startLine = range.start.line;
      const endLine   = range.end.line;

      const selectedFormatted = fmtLines
        .slice(startLine, Math.min(endLine + 1, fmtLines.length))
        .join(eol);

      const replaceRange = new vscode.Range(
        new vscode.Position(startLine, 0),
        new vscode.Position(endLine, origLines[endLine]?.length ?? 0),
      );

      return [vscode.TextEdit.replace(replaceRange, selectedFormatted)];
    } catch (err) {
      vscode.window.showErrorMessage(`SAPUI5 Formatter error: ${(err as Error).message}`);
      return [];
    }
  }
}
