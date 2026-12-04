// The only bridge between the page and the desktop shell: the page reports alerts
// so a stand request can bring the window up while it is hidden in the tray.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('postureDesktop', {
  alert: (from) => ipcRenderer.send('alert', String(from)),
});
