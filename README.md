# Posture Check

A gentle posture reminder. Every X minutes (configurable) it plays a soft tone
(singing bowl, wind chime or marimba) and a natural-sounding voice reminds you
to check your posture.

## Workspace

Open `posture.code-workspace` in VS Code (File > Open Workspace from File, or
`code posture.code-workspace`). It includes tasks (Terminal > Run Task):
**Open app in browser**, **Regenerate voices**, and **Set up voice tools (.venv)**.

## Run

Open `index.html` in a browser and press **Start**. Keep the tab open (it can be
in the background). Settings (interval, tone, volume, voice) are saved in the
browser.

## Voices

`voices.js` holds pre-recorded clips of each line in `phrases.txt`, spoken by
Microsoft neural voices (Ava, Emma, Andrew, Sonia, Natasha). To change the
phrases or voices, edit `phrases.txt` (or `VOICES` in `tools/make_voices.py`) and
regenerate:

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install edge-tts
.venv\Scripts\python.exe tools\make_voices.py
```

Only the phrase text is sent to Microsoft's speech service. The app also lists
your installed system voices, which can speak custom phrases typed in the app.

Published copy: https://claude.ai/artifact/AySyVWnuD8Yz4VMRPmb6ah
