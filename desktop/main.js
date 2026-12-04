// Posture Check desktop shell: runs index.html in its own window, keeps it
// working while hidden, and lives in the system tray.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, session, shell, nativeImage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const APP_ID = 'com.posturecheck.desktop';
const NAME = 'Posture Check';
const PAGE = pathToFileURL(path.join(__dirname, 'index.html')).href;

app.setName(NAME);
app.setAppUserModelId(APP_ID); // Windows ties notifications to this id (and to the Start menu shortcut)

// Reminders, camera checks and voices must keep running while the window is hidden.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

const shortcuts = () => [
  path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', NAME + '.lnk'),
  path.join(app.getPath('desktop'), NAME + '.lnk'),
];
const LOGIN = { path: process.execPath, args: ['--hidden'] };

// Called by install.ps1 / uninstall.ps1, then quits.
if (process.argv.includes('--install')) {
  for (const lnk of shortcuts()) {
    shell.writeShortcutLink(lnk, 'create', {
      target: process.execPath, cwd: path.dirname(process.execPath),
      icon: path.join(__dirname, 'icon.ico'), iconIndex: 0,
      appUserModelId: APP_ID, description: 'Gentle posture and stand-up reminders',
    });
  }
  app.exit(0);
} else if (process.argv.includes('--uninstall')) {
  const fs = require('fs');
  for (const lnk of shortcuts()) { try { fs.unlinkSync(lnk); } catch {} }
  app.setLoginItemSettings({ ...LOGIN, openAtLogin: false });
  app.exit(0);
} else if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  run();
}

function run() {
  let win = null, tray = null, quitting = false, toldAboutTray = false;

  const showWindow = () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
  };
  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    // Only this app's own page gets the camera and notifications; nothing else is granted.
    const ours = (wc) => !!wc && wc.getURL().startsWith(PAGE);
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
      const media = perm === 'media' && (details.mediaTypes || []).every((t) => t === 'video');
      cb(ours(wc) && (media || perm === 'notifications'));
    });
    session.defaultSession.setPermissionCheckHandler((wc, perm) =>
      ours(wc) && (perm === 'media' || perm === 'notifications'));

    const icon = path.join(__dirname, 'icon.png');
    win = new BrowserWindow({
      width: 1180, height: 860, minWidth: 420, minHeight: 500,
      title: NAME, icon, backgroundColor: '#0d2b36', autoHideMenuBar: true,
      show: !process.argv.includes('--hidden'),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true, nodeIntegration: false, sandbox: true,
        backgroundThrottling: false,
      },
    });
    win.setMenu(null);
    win.loadURL(PAGE);

    // Links open in the normal browser; the window itself never leaves the app page.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (url.startsWith(PAGE)) return;
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    });

    // Closing the window keeps the app running in the tray.
    win.on('close', (e) => {
      if (quitting) return;
      e.preventDefault(); win.hide();
      if (!toldAboutTray && Notification.isSupported()) {
        toldAboutTray = true;
        new Notification({ title: NAME, body: 'Still running in the tray. Right-click its icon to quit.', silent: true }).show();
      }
    });

    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
    tray.setToolTip(NAME);
    const menu = () => Menu.buildFromTemplate([
      { label: 'Open Posture Check', click: showWindow },
      { type: 'separator' },
      {
        label: 'Start when I sign in', type: 'checkbox',
        checked: app.getLoginItemSettings(LOGIN).openAtLogin,
        click: (item) => { app.setLoginItemSettings({ ...LOGIN, openAtLogin: item.checked }); tray.setContextMenu(menu()); },
      },
      { type: 'separator' },
      { label: 'Quit', click: () => { quitting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu());
    tray.on('click', showWindow);
    win.on('page-title-updated', (_e, title) => tray.setToolTip(title)); // e.g. "12:34 · Posture"

    // The page reports each alert. A stand request or interval reminder brings the
    // window up (without taking the keyboard) so its buttons are within reach.
    ipcMain.on('alert', (e, from) => {
      if (!win || e.sender !== win.webContents) return;
      if (from === 'stand' || from === 'timer') {
        if (win.isMinimized()) win.restore();
        if (!win.isVisible() || !win.isFocused()) win.showInactive();
        win.flashFrame(true);
      } else if (from === 'cam' && !win.isFocused()) {
        win.flashFrame(true);
      }
    });
    win.on('focus', () => win.flashFrame(false));
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => {}); // stay in the tray
}
