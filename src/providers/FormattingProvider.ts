import * as vscode from 'vscode';
import { formatDocument } from '../formatter/DocumentFormatter';
import { tokenize } from '../formatter/XmlParser';
import { formatTokens } from '../formatter/XmlFormatter';
import { getFormatterConfig } from '../config/FormatterConfig';

export class SapUi5FormattingProvider implements vscode.DocumentFormattingEditProvider {
  provideDocumentFormattingEdits(
    document: vscode.TextDocument,
    _options: vscode.FormattingOptions,
    _token: vscode.CancellationToken,
  ): vscode.TextEdit[] {
    try {
      const config = getFormatterConfig(document);
      const source = document.getText();
      const formatted = config.reformatTags
        ? formatTokens(tokenize(source), { ...config, reformatTags: true })
        : formatDocument(source, config);

      if (formatted === source) return [];

      const fullRange = new vscode.Range(
        document.positionAt(0),
        document.positionAt(source.length),
      );
      return [vscode.TextEdit.replace(fullRange, formatted)];
    } catch (err) {
      vscode.window.showErrorMessage(`SAPUI5 Formatter error: ${(err as Error).message}`);
      return [];
    }
  }
}
