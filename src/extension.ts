import * as vscode from 'vscode';
import { SapUi5FormattingProvider } from './providers/FormattingProvider';
import { SapUi5RangeFormattingProvider } from './providers/RangeProvider';
import { formatDocument } from './formatter/DocumentFormatter';
import { getFormatterConfig } from './config/FormatterConfig';

const SELECTOR: vscode.DocumentSelector = { language: 'xml' };

export function activate(context: vscode.ExtensionContext): void {
  const formattingProvider  = new SapUi5FormattingProvider();
  const rangeProvider       = new SapUi5RangeFormattingProvider();

  context.subscriptions.push(
    vscode.languages.registerDocumentFormattingEditProvider(SELECTOR, formattingProvider),
    vscode.languages.registerDocumentRangeFormattingEditProvider(SELECTOR, rangeProvider),
  );

  // Explicit command (right-click menu)
  context.subscriptions.push(
    vscode.commands.registerCommand('sapui5Formatter.formatDocument', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;

      const doc = editor.document;
      if (doc.languageId !== 'xml') {
        vscode.window.showWarningMessage('SAPUI5 Formatter: active file is not XML.');
        return;
      }

      try {
        const config = getFormatterConfig(doc);
        const source = doc.getText();
        const formatted = formatDocument(source, config);

        if (formatted === source) {
          vscode.window.setStatusBarMessage('SAPUI5 Formatter: already formatted', 3000);
          return;
        }

        await editor.edit((builder: vscode.TextEditorEdit) => {
          const fullRange = new vscode.Range(
            doc.positionAt(0),
            doc.positionAt(source.length),
          );
          builder.replace(fullRange, formatted);
        });

        vscode.window.setStatusBarMessage('SAPUI5 Formatter: document formatted', 3000);
      } catch (err) {
        vscode.window.showErrorMessage(`SAPUI5 Formatter error: ${(err as Error).message}`);
      }
    }),
  );

  // Format on save
  context.subscriptions.push(
    vscode.workspace.onWillSaveTextDocument((event: vscode.TextDocumentWillSaveEvent) => {
      const doc = event.document;
      if (doc.languageId !== 'xml') return;

      const config = getFormatterConfig(doc);
      const ws = vscode.workspace.getConfiguration('sapui5Formatter', doc.uri);
      if (!ws.get<boolean>('formatOnSave')) return;

      const source = doc.getText();
      let formatted: string;
      try {
        formatted = formatDocument(source, config);
      } catch {
        return;
      }

      if (formatted === source) return;

      const fullRange = new vscode.Range(
        doc.positionAt(0),
        doc.positionAt(source.length),
      );
      event.waitUntil(
        Promise.resolve([vscode.TextEdit.replace(fullRange, formatted)]),
      );
    }),
  );
}

export function deactivate(): void {
  // nothing to clean up
}
