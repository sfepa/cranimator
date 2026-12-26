// What the page may ask of the desktop shell: nothing more than this.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('crDesktop', {
  info: () => ipcRenderer.invoke('cr:info'),
  openDataFolder: () => ipcRenderer.invoke('cr:openData'),
  openPath: p => ipcRenderer.invoke('cr:openPath', p),
  fs: (op, base, rel, data) => ipcRenderer.invoke('cr:fs', op, base, rel, data),
  pickFolder: (title, def) => ipcRenderer.invoke('cr:pickFolder', title, def),
  pickProject: def => ipcRenderer.invoke('cr:pickProject', def),
  readFile: p => ipcRenderer.invoke('cr:readFile', p),
  keepAwake: on => ipcRenderer.invoke('cr:keepAwake', !!on),
  dslr: cmd => ipcRenderer.invoke('cr:dslr', cmd)
});
