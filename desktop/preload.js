// The only bridge between the page and the desktop shell: the page reports alerts
// (and when they're dealt with) so the window can pop up, and hears whether the
// computer's sound is muted.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('postureDesktop', {
  mac: process.platform === 'darwin',
  alert: (from, popup) => ipcRenderer.send('alert', String(from), !!popup),
  cover: () => ipcRenderer.send('cover'),
  alertDone: () => ipcRenderer.send('alert-done'),
  onSound: (cb) => { ipcRenderer.on('sound', (_e, s) => cb({ ...s })); ipcRenderer.send('sound?'); },
  onPopped: (cb) => ipcRenderer.on('popped', () => cb()),
  log: (msg) => ipcRenderer.send('log', String(msg)),
});
