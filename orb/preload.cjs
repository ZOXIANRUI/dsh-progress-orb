'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('orbNative', {
  getConfig: () => ipcRenderer.invoke('orb:get-config'),
  setVisible: (visible) => ipcRenderer.send('orb:set-visible', Boolean(visible)),
  setSize: (width, height) => ipcRenderer.send('orb:set-size', { width, height }),
  dragStart: () => ipcRenderer.send('orb:drag-start'),
  dragMove: () => ipcRenderer.send('orb:drag-move'),
  dragEnd: () => ipcRenderer.send('orb:drag-end'),
  resetPosition: () => ipcRenderer.send('orb:reset-position'),
  sendTelemetry: (info) => ipcRenderer.send('orb:telemetry', info),
  onBlurred: (cb) => {
    const listener = () => cb()
    ipcRenderer.on('orb:blurred', listener)
    return () => ipcRenderer.removeListener('orb:blurred', listener)
  },
})
