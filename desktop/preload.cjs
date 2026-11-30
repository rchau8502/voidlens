const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('voidlensDesktop', {
  platform: process.platform,
  chrome: process.versions.chrome,
  electron: process.versions.electron,
})
