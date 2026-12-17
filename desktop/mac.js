// The parts of the desktop shell that work differently on a Mac. Used by main.js.
const { app, Menu, systemPreferences } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const APP_ID = 'com.posturecheck.desktop';
const AGENT = path.join(os.homedir(), 'Library', 'LaunchAgents', APP_ID + '.plist');
const BUNDLE = path.resolve(process.execPath, '..', '..', '..'); // .../Posture Check.app

// "Start when I sign in": a launch agent rather than macOS's login-item call, which
// expects an app signed with an Apple developer account. Starts with the window hidden.
const login = {
  get: () => fs.existsSync(AGENT),
  set(on) {
    if (!on) { fs.rmSync(AGENT, { force: true }); return; }
    const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const args = ['/usr/bin/open', '-g', BUNDLE, '--args', '--hidden'];
    fs.mkdirSync(path.dirname(AGENT), { recursive: true });
    fs.writeFileSync(AGENT, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${APP_ID}</string>
  <key>ProgramArguments</key><array>${args.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`);
  },
};

// macOS asks the user about the camera the first time, then remembers the answer.
const askCamera = () => systemPreferences.askForMediaAccess('camera').catch(() => false);

// "output volume:44, input volume:75, alert volume:100, output muted:false". A speaker with
// no volume control (many monitors) reports "missing value": assume it can be heard.
function parseVolume(text) {
  const vol = /output volume:([^,]+)/.exec(text), muted = /output muted:(\w+)/.exec(text);
  if (!vol) return null;
  const n = Number(vol[1]);
  return { none: false, muted: !!muted && muted[1] === 'true', volume: Number.isFinite(n) ? n / 100 : 1 };
}
// Calls back with the speaker's state every 4 seconds; returns a function that stops it.
function watchVolume(cb) {
  const check = () => execFile('/usr/bin/osascript', ['-e', 'get volume settings'], { timeout: 3000 }, (err, out) => {
    const s = err ? null : parseVolume(out); if (s) cb(s);
  });
  check();
  const id = setInterval(check, 4000);
  return () => clearInterval(id);
}

// The menu at the top of the screen: Quit, Hide, copy and paste, Minimize and Close.
const menuBar = () => Menu.setApplicationMenu(Menu.buildFromTemplate([
  { role: 'appMenu' }, { role: 'editMenu' },
  { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] },
]));

module.exports = { login, askCamera, parseVolume, watchVolume, menuBar };
