const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("captureBridge", {
  complete: (payload) => ipcRenderer.invoke("capture:complete", payload),
  cancel: () => ipcRenderer.send("capture:cancel"),
  onInit: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("capture:init", listener);
    return () => ipcRenderer.removeListener("capture:init", listener);
  }
});
