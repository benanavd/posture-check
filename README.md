# Posture Check

A gentle posture reminder. Every X minutes (configurable) it plays a soft tone
(singing bowl, wind chime or marimba) and a natural-sounding voice reminds you
to check your posture.

With the camera on, it also watches your posture (slouching, leaning in,
tilting), asks you to stand up at each reminder and notices when you do. Video
never leaves your computer.

## Use it in a browser

Open https://benanavd.github.io/posture-check/ (any computer, Chrome or Edge
recommended), or open `index.html` from a copy of this repository. The
reminder timer starts as soon as the page opens; **Pause** stops it. Keep the
tab open (it can be in the background). Settings are saved in the browser.

## Install on your computer (Windows)

The desktop app adds a few things the browser can't do: it pops its window up
when it's time to stand or your posture is off, lives in the tray, can start
when you sign in, and notices when your sound is muted. You need Windows 10 or
11 and an internet connection; no admin rights or other tools.

1. On https://github.com/benanavd/posture-check, click **Code** >
   **Download ZIP** and unzip it anywhere (or `git clone` it).
2. Open PowerShell in that folder: click the File Explorer address bar, type
   `powershell` and press Enter.
3. Run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\build_desktop.ps1 -Install
   ```

   It downloads Electron (about 100 MB, checksum-verified), builds the app,
   installs it with Start menu and desktop shortcuts, and starts it.
4. In the app, press **Turn on camera**, sit tall with your head and both
   shoulders in view, and press **Calibrate**.

To update, download the code again and rerun step 3. To remove it, use
Settings > Apps > Installed apps. Using an AI coding agent (Claude Code,
Codex)? Ask it to install this repository; `AGENTS.md` tells it how.

## Install on your computer (Mac)

The Mac app is new and hasn't been tried on a real Mac yet. You need macOS 13 or
later (Apple silicon or Intel) and an internet connection; no admin password,
Xcode or Apple developer account.

1. On https://github.com/benanavd/posture-check, click **Code** >
   **Download ZIP** and unzip it.
2. Open **Terminal**, type `cd` and a space, drag the unzipped folder onto the
   window and press Return.
3. Run:

   ```bash
   bash tools/build_desktop_mac.sh --install
   ```

   It downloads Electron (about 120 MB, checksum-verified), builds the app,
   puts it in the Applications folder inside your home folder, and starts it.
4. Press **Turn on camera** and allow the camera when macOS asks. Sit tall with
   your head and both shoulders in view, and press **Calibrate**.

To update, download the code again and rerun step 3; macOS will ask about the
camera again. To remove the app and its settings, run
`bash tools/build_desktop_mac.sh --uninstall`.

## Workspace

Open `posture.code-workspace` in VS Code (File > Open Workspace from File, or
`code posture.code-workspace`). It includes tasks (Terminal > Run Task):
**Open app in browser**, **Regenerate voices**, and **Set up voice tools (.venv)**.

## Desktop app (Windows)

Build and install it with the **Build and install desktop app** task, or:

```powershell
powershell -ExecutionPolicy Bypass -File tools\build_desktop.ps1 -Install
```

The script downloads a pinned Electron release (no Node needed; checksums are
verified), builds `build\Posture Check\`, installs it to
`%LOCALAPPDATA%\Programs\Posture Check` and adds Start menu and desktop
shortcuts. The install needs no admin rights and takes about 310 MB.

The desktop app works like the web page, but:

- it uses the camera without asking;
- it can make sound without a click;
- closing the window keeps it running in the tray. Right-click the tray icon to
  quit or to turn on **Start when I sign in**;
- a stand request brings the window back up without taking the keyboard;
- when an alert brings the window up, it goes back to the taskbar or tray once
  you've sat up, stood up or pressed a button. If you opened the window
  yourself, it stays open until you minimize it;
- with **Pop up this window when it's time to stand or my posture is off**
  ticked, a stand request or posture warning brings the window to the front,
  on top of everything, with the camera view showing. It goes back where it
  was once you've dealt with it. It pops up like this anyway when your
  computer's sound is muted or the volume is at zero, so you'd otherwise miss
  it. `desktop/volume.ps1` checks the speaker every 2 seconds;
- if you don't respond within 10 seconds of a posture warning or a stand
  request, the window fills the screen your mouse is on. Sit up or stand up, or
  press one of its buttons, and it goes back to its old size and place. Change
  the time or turn it off under **If I don't sit up or stand up when asked,
  fill the whole screen**.

Its settings are separate from the browser's, so calibrate again in the app.
Remove it from Settings > Apps > Installed apps; that also deletes its
settings. Run the script again after changing `index.html` to update the app.
The shell is in `desktop/`.

On a Mac the app works the same way, with these differences: its icon is in the
menu bar (click it for the menu, including **Start when I sign in**), it
minimizes to the Dock, macOS asks before the camera is used, and its settings are
in `~/Library/Application Support/Posture Check`. The Mac-only code is in
`desktop/mac.js`.

## Camera watch

Turn on the camera, sit tall with your head and both shoulders in view, and
press **Calibrate**. The app checks your posture about once a second and warns
you when you stay slouched, leaned in toward the screen or tilted for longer
than the "Warn me after" time. The warning says what is off ("You're leaning in
toward the screen…"), using your tone, voice and notification settings. Until
you fix it, the voice repeats it every 10 seconds (**If I don't fix it, remind
me again every**), a little louder each time, up to four times your volume
setting. Holding good posture for 3 seconds resets it.

Stretching doesn't count as poor posture: with your arms overhead or your
hands behind your head (a wrist or elbow above your eyes, or both elbows
raised well above your shoulders), the check shows **Stretching** and pauses,
until 5 seconds after you lower your arms. Adjust
**Sensitivity** if it nags too much or too little, and recalibrate whenever you
move your chair or camera.

If you have more than one camera, pick one under **Camera**. The names appear
once you have turned the camera on and allowed access. Each camera keeps its
own calibration, so press **Calibrate** the first time you use a new one. If
the chosen camera is unplugged, the app uses the default one until you turn the
camera on again with it connected.

**Take photo** copies a picture from the camera to the clipboard, ready to paste
into another program. Press it to get ready: the posture and stand-up checks
pause, but the clock keeps running (a reminder that comes due waits until you're
done). Then press **Snap it** to take the picture, or **Cancel**. Either way, and
after 2 minutes if you forget, the checks start again. It's the plain picture,
without the posture lines and not mirrored like the preview, and the app never
sends it anywhere.

The desktop app also saves each photo in `Posture Check Photos` in your user
folder and keeps the last 10. Change the number under **Keep the last** (0 saves
none) and the place with **Change folder**; if you pick a folder that OneDrive or
iCloud syncs, they will upload the photos. When a new photo goes over the number,
the oldest are deleted for good. To keep one, rename it: only files still named
like `Posture Check 2026-12-27 09.45.12.png` are deleted. Removing the app leaves
the folder alone.

Pose detection is MediaPipe Pose Landmarker, running in the page. Video frames
never leave your computer; the library (`@mediapipe/tasks-vision`, pinned to
1.3.0) and the model (about 20 MB in all) are downloaded from a CDN the first
time you turn the camera on, so that step needs an internet connection. It keeps
working while the tab is in the background or the window is minimized.

## Stand-up reminders

With **Ask me to stand up at each reminder** on (the default), each interval
reminder asks you to stand, and the next countdown only starts once you have.
Until then it repeats the request every minute. Without the camera you press
**I stood up**. Posture warnings pause while a stand request is open.

With Camera watch on, the app notices whenever you get up, asked or not. It
counts you as up when:

- your shoulders rise by more than about a third of their width for
  3 seconds; or
- you leave the picture, move well away from the desk, or lie down, for
  10 seconds.

The clock stops the moment you get up, and the posture check pauses. After
30 seconds up or away it counts as a break (change the time under **Standing or
being away counts after at least**, 5 to 600 seconds): the clock goes back to the full
interval and starts once you've been back in your seat for 3 seconds, even if
you had paused it. If you're back sooner, the clock carries on from where it
stopped; if you'd been asked to stand, it doesn't count and the request comes back. Posture warnings
resume 10 seconds after you sit down, giving you time to settle in. Each break
counts as a check-in.

If it still thinks you're up while you're sitting there (say the camera moved
or zoomed), it corrects itself once it has seen you sitting still with your
face and shoulders in view for 30 seconds. Clicking anywhere in the app also
tells it you're back.

## Voices

`voices.js` holds pre-recorded clips spoken by Microsoft neural voices (Ava,
Emma, Andrew, Sonia, Natasha) of:

- `phrases.txt`: posture reminders (interval reminders with standing turned off)
- `stand_phrases.txt`: stand-up requests
- `issue_phrases.txt`: what the camera saw was off, as `key: text`
  (keys `slouch`, `lean`, `stilt`, `htilt`)

To change the phrases or voices, edit those files (or `VOICES` in
`tools/make_voices.py`) and regenerate:

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install edge-tts
.venv\Scripts\python.exe tools\make_voices.py
```

Only the phrase text is sent to Microsoft's speech service. The app also lists
your installed system voices, which can speak custom phrases typed in the app.
