const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopBridge", {
  getConfig: () => ipcRenderer.invoke("desktop:get-config"),
  saveConfig: (config) => ipcRenderer.invoke("desktop:save-config", config),
  startCapture: (payload) => ipcRenderer.invoke("desktop:start-capture", payload),
  translate: (payload) => ipcRenderer.invoke("desktop:translate", payload),
  chat: (payload) => ipcRenderer.invoke("desktop:chat", payload),
  testModel: (payload) => ipcRenderer.invoke("desktop:test-model", payload),
  reversePrompt: (payload) => ipcRenderer.invoke("desktop:reverse-prompt", payload),
  resize: (mode, direction) => ipcRenderer.invoke("desktop:resize", { mode, direction }),
  updateToolbarBounds: (bounds) => ipcRenderer.invoke("desktop:update-toolbar-bounds", bounds),
  setToolbarAnchor: (bounds) => ipcRenderer.invoke("desktop:set-toolbar-anchor", bounds),
  dockTop: (payload) => ipcRenderer.invoke("desktop:dock-top", payload),
  maybeDockTop: (payload) => ipcRenderer.invoke("desktop:maybe-dock-top", payload),
  getPointerState: () => ipcRenderer.invoke("desktop:get-pointer-state"),
  showToast: (payload) => ipcRenderer.invoke("desktop:show-toast", payload),
  copy: (text) => ipcRenderer.invoke("desktop:copy", text),
  export: (text) => ipcRenderer.invoke("desktop:export", text),
  hide: () => ipcRenderer.send("desktop:hide"),
  onShortcutOcr: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("desktop-shortcut-ocr", listener);
    return () => ipcRenderer.removeListener("desktop-shortcut-ocr", listener);
  },
  onCaptureResult: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:capture-result", listener);
    return () => ipcRenderer.removeListener("desktop:capture-result", listener);
  },
  onCaptureSubmitted: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:capture-submitted", listener);
    return () => ipcRenderer.removeListener("desktop:capture-submitted", listener);
  },
  onTopDockState: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop:top-dock-state", listener);
    return () => ipcRenderer.removeListener("desktop:top-dock-state", listener);
  }
});
