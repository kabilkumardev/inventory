const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  ping: () => ipcRenderer.invoke('desktop:ping'),
})
