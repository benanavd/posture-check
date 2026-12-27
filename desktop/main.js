// Posture Check desktop shell: runs index.html in its own window, keeps it
// working while hidden, and lives in the system tray (the menu bar on a Mac).
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, session, shell, screen, nativeImage, dialog } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { spawn } = require('child_process');

const APP_ID = 'com.posturecheck.desktop';
const NAME = 'Posture Check';
const mac = process.platform === 'darwin' ? require('./mac') : null; // null on Windows
const PAGE = pathToFileURL(path.join(__dirname, 'index.html')).href;

app.setName(NAME);
// For testing: a separate settings folder, and a stand-in for the speaker-volume helper.
if (process.env.POSTURE_PROFILE) app.setPath('userData', process.env.POSTURE_PROFILE);
const VOLUME_SCRIPT = process.env.POSTURE_VOLUME_SCRIPT || path.join(__dirname, 'volume.ps1');
if (!mac) app.setAppUserModelId(APP_ID); // Windows ties notifications to this id (and to the Start menu shortcut)

// Reminders, camera checks and voices must keep running while the window is hidden.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// The app stores no secrets, so keep it out of the Mac keychain (and its password prompts).
if (mac) app.commandLine.appendSwitch('use-mock-keychain');

const shortcuts = () => [
  path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', NAME + '.lnk'),
  path.join(app.getPath('desktop'), NAME + '.lnk'),
];
const LOGIN = { path: process.execPath, args: ['--hidden'] };
const login = mac ? mac.login : {
  get: () => app.getLoginItemSettings(LOGIN).openAtLogin,
  set: (on) => app.setLoginItemSettings({ ...LOGIN, openAtLogin: on }),
};

// Called by build_desktop.ps1 / uninstall.ps1 (Windows), then quits.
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
    raise();
  };
  // A Mac app has to be brought forward as well as its window.
  const raise = () => {
    if (mac) app.show();
    win.show(); win.moveTop();
    if (mac) app.focus({ steal: true });
    win.focus();
  };
  // On top of everything, and on a Mac in whichever desktop (Space) is showing.
  const keepOnTop = (on) => {
    win.setAlwaysOnTop(on, 'pop-up-menu');
    if (mac) win.setVisibleOnAllWorkspaces(on, { skipTransformProcessType: true });
  };

  app.whenReady().then(() => {
    // Only this app's own page gets the camera, notifications and copying to the clipboard; nothing else is granted.
    const ours = (wc) => !!wc && wc.getURL().startsWith(PAGE);
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
      const media = perm === 'media' && (details.mediaTypes || []).every((t) => t === 'video');
      if (mac && media && ours(wc)) { mac.askCamera().then(cb); return; }
      cb(ours(wc) && (media || perm === 'notifications' || perm === 'clipboard-sanitized-write'));
    });
    session.defaultSession.setPermissionCheckHandler((wc, perm) =>
      ours(wc) && (perm === 'media' || perm === 'notifications' || perm === 'clipboard-sanitized-write'));

    const icon = path.join(__dirname, 'icon.png');
    win = new BrowserWindow({
      width: 1180, height: 860, minWidth: 420, minHeight: 500,
      title: NAME, icon, backgroundColor: '#0d2b36', autoHideMenuBar: true,
      show: !process.argv.includes('--hidden'),
      fullscreenable: !mac, // a Mac full-screen window can't be popped up, resized or hidden like this
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true, nodeIntegration: false, sandbox: true,
        backgroundThrottling: false,
      },
    });
    if (mac) mac.menuBar(); else win.setMenu(null);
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
        new Notification({ title: NAME, body: mac ? 'Still running in the menu bar. Click its icon to quit.' : 'Still running in the tray. Right-click its icon to quit.', silent: true }).show();
      }
    });

    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, mac ? 'trayTemplate.png' : 'tray.png')));
    tray.setToolTip(NAME);
    const menu = () => Menu.buildFromTemplate([
      { label: 'Open Posture Check', click: () => userOpened() },
      { type: 'separator' },
      {
        label: 'Start when I sign in', type: 'checkbox',
        checked: login.get(),
        click: (item) => { try { login.set(item.checked); } catch (err) { log('start at sign-in: ' + err.message); } tray.setContextMenu(menu()); },
      },
      { type: 'separator' },
      { label: 'Quit', click: () => { quitting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu());
    if (!mac) tray.on('click', () => userOpened()); // on a Mac a click opens the menu
    win.on('page-title-updated', (_e, title) => tray.setToolTip(title)); // e.g. "12:34 · Posture"

    // The page reports each alert. With popup set (pop-ups chosen, or the sound is off)
    // the window comes to the front and stays on top until the alert is dealt with,
    // then goes back to where it was. Otherwise a stand request or interval reminder
    // still brings the window up, without taking the keyboard, so its buttons are in reach.
    // If the app brought the window up, it goes back to the taskbar or tray afterwards. If you
    // had opened it yourself, or you open or minimize it meanwhile, it's left the way you put it.
    let popped = null; // how the window was before an alert brought it up
    let restored = null; // the size it was last put back to
    const remember = () => { if (!popped) popped = { hidden: !win.isVisible() && !win.isMinimized(), minimized: win.isMinimized() }; };
    const userOpened = () => { if (popped) popped.hidden = popped.minimized = false; showWindow(); };
    app.on('second-instance', () => userOpened());
    app.on('activate', () => userOpened()); // Mac: the Dock icon, or opening the app again
    win.on('minimize', () => { if (popped) popped.minimized = true; });
    win.on('hide', () => { if (popped) popped.hidden = true; });
    ipcMain.on('alert', (e, from, popup) => {
      if (!win || e.sender !== win.webContents) return;
      if (popup) {
        const before = win.isMinimized() ? 'minimized' : win.isVisible() ? 'open' : 'in the tray';
        remember();
        if (win.isMinimized()) win.restore();
        keepOnTop(true); raise();
        win.webContents.send('popped');
        log(`pop up (${from}): window was ${before}; now visible=${win.isVisible()} minimized=${win.isMinimized()} on top=${win.isAlwaysOnTop()}`);
      } else if (from === 'stand' || from === 'timer') {
        remember();
        if (win.isMinimized()) win.restore();
        if (mac) app.show();
        if (!win.isVisible() || !win.isFocused()) win.showInactive();
        win.flashFrame(true);
      } else if (from === 'cam' && !win.isFocused()) {
        win.flashFrame(true);
      }
    });
    // A posture warning that's still being ignored: fill the screen the mouse is on until
    // it's dealt with, then put the window back where and how it was.
    ipcMain.on('cover', (e) => {
      if (!win || e.sender !== win.webContents) return;
      remember();
      if (win.isMinimized()) win.restore();
      if (!popped.cover) {
        let bounds = mac ? win.getBounds() : win.getNormalBounds();
        if (restored && JSON.stringify(bounds) === restored.got) bounds = restored.asked;
        popped.cover = { maximized: !mac && win.isMaximized(), bounds };
      }
      const to = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      if (mac) win.setBounds(to.workArea); // "maximize" on a Mac is a zoom that may not fill the screen
      else if (screen.getDisplayMatching(win.getBounds()).id !== to.id) {
        if (win.isMaximized()) win.unmaximize();
        win.setBounds(to.workArea);
      }
      keepOnTop(true);
      if (!mac) { win.show(); win.maximize(); }
      raise();
      win.webContents.send('popped');
      log(`filled the screen: ${JSON.stringify(win.getBounds())} maximized=${win.isMaximized()} on top=${win.isAlwaysOnTop()}`);
    });
    ipcMain.on('alert-done', (e) => {
      if (!win || e.sender !== win.webContents || !popped) return;
      const was = popped; popped = null;
      keepOnTop(false);
      if (was.cover) {
        const resize = () => {
          if (!mac && win.isMaximized()) win.unmaximize();
          win.setBounds(was.cover.bounds);
          win.setBounds(was.cover.bounds); // again: crossing to a screen with other scaling resizes the window
          // rounding on a scaled screen can make it a pixel bigger; remember, so that doesn't add up
          restored = { asked: was.cover.bounds, got: JSON.stringify(win.getNormalBounds()) };
          if (was.cover.maximized) win.maximize();
        };
        // if you put the window away while it filled the screen, resize it when you next open it
        if (win.isMinimized()) win.once('restore', () => setTimeout(resize));
        else if (!win.isVisible()) win.once('show', () => setTimeout(resize));
        else resize();
      }
      if (was.hidden) win.hide(); else if (was.minimized) win.minimize();
      log(`alert dealt with: window back ${was.hidden ? 'to the tray' : was.minimized ? 'to minimized' : 'to normal'}`);
    });
    win.on('focus', () => win.flashFrame(false));

    // Photos taken with "Take photo". The default folder is outside Pictures and Documents, which
    // OneDrive and iCloud often upload.
    const photos = require('./photos')(path.join(app.getPath('userData'), 'photos.json'),
      path.join(app.getPath('home'), NAME + ' Photos'));
    const answer = (name, fn) => ipcMain.handle(name, (e, arg) => {
      if (!win || e.sender !== win.webContents) throw new Error('not allowed');
      return fn(arg);
    });
    answer('photo-settings', () => photos.get());
    answer('photo-keep', (n) => photos.setKeep(n));
    answer('photo-save', (data) => photos.save(data));
    answer('photo-open', () => shell.openPath(photos.makeDir()));
    answer('photo-folder', async () => {
      const r = await dialog.showOpenDialog(win, { title: 'Where to keep photos', defaultPath: photos.get().dir, properties: ['openDirectory', 'createDirectory'] });
      return r.canceled || !r.filePaths[0] ? photos.get() : photos.setDir(r.filePaths[0]);
    });

    // Event log (events.log in the settings folder): what the page reports, plus what
    // happens to the window. Kept to about 1 MB across two files.
    const fs = require('fs');
    const logFile = path.join(app.getPath('userData'), 'events.log');
    const log = (msg) => {
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const line = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${msg}\n`;
      try {
        if (fs.existsSync(logFile) && fs.statSync(logFile).size > 512 * 1024) fs.renameSync(logFile, logFile.replace(/\.log$/, '.old.log'));
        fs.appendFileSync(logFile, line);
      } catch {}
    };
    log(`app started (version ${app.getVersion()})`);
    ipcMain.on('log', (e, msg) => { if (win && e.sender === win.webContents) log(String(msg).slice(0, 500)); });
    for (const ev of ['minimize', 'restore', 'hide', 'show']) win.on(ev, () => log('window ' + ev + (popped ? ' (popped up)' : '')));

    // Watch the speaker so alerts can pop up when they can't be heard.
    const sound = { silent: false, muted: false, volume: 1, none: false };
    const sendSound = () => win && !win.isDestroyed() && win.webContents.send('sound', sound);
    ipcMain.on('sound?', (e) => { if (win && e.sender === win.webContents) sendSound(); });
    const heard = (next) => {
      next.silent = next.none || next.muted || next.volume < 0.02;
      if (next.silent !== sound.silent || next.muted !== sound.muted || next.none !== sound.none ||
          Math.abs(next.volume - sound.volume) >= 0.01) { Object.assign(sound, next); sendSound(); }
    };
    if (mac) { app.on('will-quit', mac.watchVolume(heard)); return; }
    const helper = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', VOLUME_SCRIPT, '-ParentId', String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    helper.stdout.on('data', (d) => {
      buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop();
      const last = lines.filter(Boolean).pop(); if (!last) return;
      const [m, v] = last.trim().split(/\s+/);
      heard({ none: m === 'none', muted: m === 'True', volume: +v || 0 });
    });
    helper.on('error', () => {});
    app.on('will-quit', () => { try { helper.kill(); } catch {} });
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => {}); // stay in the tray
}
