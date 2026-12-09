// What the page may ask of the desktop shell: nothing more than this.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('crDesktop', {
  info: () => ipcRenderer.invoke('cr:info'),
  openDataFolder: () => ipcRenderer.invoke('cr:openData')
});
