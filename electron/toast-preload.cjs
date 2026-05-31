const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("toastBridge", {
  onShow: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("toast:show", listener);
    return () => ipcRenderer.removeListener("toast:show", listener);
  }
});
