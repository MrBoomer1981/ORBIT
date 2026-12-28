const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('orbit', {
  events: (source) => ipcRenderer.invoke('events', source),
  citation: (id) => ipcRenderer.invoke('citation', id),
  notify: (body) => ipcRenderer.invoke('notify', body),
  onInbox: (callback) => {
    ipcRenderer.on('inbox', () => callback())
  },
  onNotifyFailed: (callback) => {
    ipcRenderer.on('notify-failed', () => callback())
  },
  catalog: () => ipcRenderer.invoke('catalog'),
  memory: () => ipcRenderer.invoke('memory'),
  check: (step, data) => ipcRenderer.invoke('check', step, data),
})
