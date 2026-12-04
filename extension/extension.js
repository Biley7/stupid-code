const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const DEFAULT_BACKEND_URL = 'https://stupid-code-api.onrender.com';
let panel = null;
let backendProc = null;
let statusBar = null;

function getWorkspaceRoot() {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
}

function loadEnvFile(root) {
  const envPath = path.join(root, '.env');
  const extra = {};
  if (!fs.existsSync(envPath)) return extra;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key) extra[key] = val;
  }
  return extra;
}

function getBackendUrl() {
  const configured = vscode.workspace
    .getConfiguration('stupidCode')
    .get('backendUrl', DEFAULT_BACKEND_URL);
  const url = String(configured || DEFAULT_BACKEND_URL).trim() || DEFAULT_BACKEND_URL;
  return url.replace(/\/+$/, '');
}

function isLocalBackend(url) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

async function isBackendHealthy() {
  try {
    const res = await fetch(`${getBackendUrl()}/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureBackendRunning() {
  const backendUrl = getBackendUrl();
  if (!isLocalBackend(backendUrl)) {
    // Hosted API: nothing to spawn. Fire a non-blocking warm-up so a cold
    // instance starts booting while the panel opens.
    fetch(`${backendUrl}/health`, { signal: AbortSignal.timeout(60000) }).catch(() => {});
    return true;
  }

  if (await isBackendHealthy()) return true;
  const root = getWorkspaceRoot();
  const uvicorn = path.join(root, '.venv', 'bin', 'uvicorn');
  if (!fs.existsSync(uvicorn)) return false;

  if (!backendProc) {
    const env = { ...process.env, ...loadEnvFile(root) };
    backendProc = spawn(
      uvicorn,
      ['backend.api.main:create_app', '--factory', '--host', '127.0.0.1', '--port', '8000'],
      { cwd: root, env, stdio: 'ignore' }
    );
    backendProc.on('exit', () => { backendProc = null; });
  }

  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 300));
    if (await isBackendHealthy()) return true;
  }
  return false;
}

function buildWebviewHtml(webview, context) {
  const mediaDir = path.join(context.extensionPath, 'media');
  let html = fs.readFileSync(path.join(mediaDir, 'index.html'), 'utf8');

  html = html.replace(/(src|href)="\.\/([^"]+)"/g, (_, attr, rel) => {
    const uri = webview.asWebviewUri(vscode.Uri.file(path.join(mediaDir, rel)));
    return `${attr}="${uri}"`;
  });

  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource};">`;
  return html.replace('</head>', `${csp}\n</head>`);
}

async function openAutopsyPanel(context, focusFile) {
  await ensureBackendRunning();

  if (panel) {
    panel.reveal(vscode.ViewColumn.One);
  } else {
    panel = vscode.window.createWebviewPanel(
      'stupidCodeAutopsy',
      'Stupid Code — Autopsy',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'media'))],
      }
    );

    panel.webview.html = buildWebviewHtml(panel.webview, context);

    panel.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'api-request') {
        try {
          const res = await fetch(`${getBackendUrl()}${msg.path}`, {
            method: msg.method || 'GET',
            headers: msg.body ? { 'Content-Type': 'application/json' } : undefined,
            body: msg.body,
          });
          const text = await res.text();
          panel?.webview.postMessage({
            type: 'api-response',
            id: msg.id,
            status: res.status,
            text,
            retryAfter: res.headers.get('Retry-After') || undefined,
          });
        } catch (err) {
          panel?.webview.postMessage({
            type: 'api-response',
            id: msg.id,
            error: String(err?.message || err),
          });
        }
      } else if (msg.type === 'open-file' && typeof msg.filePath === 'string') {
        const fullPath = path.join(getWorkspaceRoot(), msg.filePath);
        if (fs.existsSync(fullPath)) {
          const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
          await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false });
        }
      } else if (msg.type === 'vitals-update' && statusBar) {
        const pct = msg.total > 0 ? Math.round((msg.mastered / msg.total) * 100) : 0;
        statusBar.text = `$(pulse) Autopsy: ${pct}% (${msg.mastered}/${msg.total})`;
        statusBar.show();
      }
    });

    panel.onDidDispose(() => { panel = null; });
  }

  if (focusFile) {
    setTimeout(() => {
      panel?.webview.postMessage({ type: 'kiro-focus-file', filePath: focusFile });
    }, 600);
  }
}

class SidebarProvider {
  getTreeItem(item) { return item; }
  getChildren() {
    const open = new vscode.TreeItem('Open Code Autopsy Canvas', vscode.TreeItemCollapsibleState.None);
    open.command = { command: 'stupidCode.openAutopsy', title: 'Open Code Autopsy' };
    open.iconPath = new vscode.ThemeIcon('graph');

    const active = new vscode.TreeItem('Autopsy Current Editor File', vscode.TreeItemCollapsibleState.None);
    active.command = { command: 'stupidCode.autopsyFile', title: 'Autopsy Current File' };
    active.iconPath = new vscode.ThemeIcon('file-code');

    return [open, active];
  }
}

function activate(context) {
  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = 'stupidCode.openAutopsy';
  statusBar.text = '$(pulse) Stupid Code';
  statusBar.tooltip = 'Open Stupid Code Autopsy inside Kiro';
  statusBar.show();
  context.subscriptions.push(statusBar);

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('stupidCode.sidebar', new SidebarProvider()),
    vscode.commands.registerCommand('stupidCode.openAutopsy', () => openAutopsyPanel(context)),
    vscode.commands.registerCommand('stupidCode.autopsyFile', async (uri) => {
      const root = getWorkspaceRoot();
      const codeExts = new Set(['.py', '.ts', '.tsx', '.js', '.jsx', '.java']);
      let targetUri = uri || vscode.window.activeTextEditor?.document.uri;
      if (!targetUri || !codeExts.has(path.extname(targetUri.fsPath).toLowerCase())) {
        const visibleCode = vscode.window.visibleTextEditors.find((ed) =>
          codeExts.has(path.extname(ed.document.uri.fsPath).toLowerCase())
        );
        if (visibleCode) targetUri = visibleCode.document.uri;
      }
      if (!targetUri || !codeExts.has(path.extname(targetUri.fsPath).toLowerCase())) {
        const found = await vscode.workspace.findFiles('**/*.{py,ts,tsx,js,jsx,java}', '{**/node_modules/**,**/.venv/**,**/dist/**,**/tests/**}', 60);
        const items = found.map((u) => ({ label: path.relative(root, u.fsPath).replace(/\\/g, '/'), uri: u })).sort((a, b) => a.label.localeCompare(b.label));
        const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Select a source file to autopsy in Kiro' });
        if (!picked) return;
        targetUri = picked.uri;
      }
      const rel = path.relative(root, targetUri.fsPath).replace(/\\/g, '/');
      return openAutopsyPanel(context, rel);
    })
  );
}

function deactivate() {
  if (backendProc) {
    backendProc.kill();
    backendProc = null;
  }
}

module.exports = { activate, deactivate };
