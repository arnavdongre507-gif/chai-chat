const { app, BrowserWindow, session } = require('electron');
function open() {
  const win = new BrowserWindow({ width: 1180, height: 760, minWidth: 900, minHeight: 600,
    backgroundColor: '#F5F0E8', autoHideMenuBar: true, icon: __dirname + '/icon.png',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadFile('index.html');
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}
app.setAppUserModelId('com.example.chaichat');
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(['media', 'notifications'].includes(p)));
  app.dock?.setIcon(__dirname + '/icon.png');
  open();
  app.on('activate', () => BrowserWindow.getAllWindows().length || open());
});
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
