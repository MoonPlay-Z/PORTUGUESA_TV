"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("portugDesktopInfo", Object.freeze({
  platform: "windows",
  appVersion: "3.1.96",
  basePortugVersion: "3.1.96",
  discoverDlnaDevices: () => ipcRenderer.invoke("portug:dlna:discover"),
  castToDlnaDevice: payload => ipcRenderer.invoke("portug:dlna:cast", payload),
  stopDlnaCasting: () => ipcRenderer.invoke("portug:dlna:stop"),
  goBackPlutoPlayer: () => ipcRenderer.invoke("portug:pluto:back"),
  closePlutoPlayer: () => ipcRenderer.invoke("portug:pluto:close"),
  onPlutoPlayerState: callback => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("portug:pluto:state", listener);
    return () => ipcRenderer.removeListener("portug:pluto:state", listener);
  },
  toggleFullscreen: () => ipcRenderer.invoke("portug:window:toggle-fullscreen"),
  getFullscreenState: () => ipcRenderer.invoke("portug:window:is-fullscreen"),
  getWindowInfo: () => ipcRenderer.invoke("portug:window:get-info"),
  setWindowSize: payload => ipcRenderer.invoke("portug:window:set-size", payload),
  maximizeWindow: () => ipcRenderer.invoke("portug:window:maximize"),
  getVideoProfile: () => ipcRenderer.invoke("portug:video-profile:get"),
  setVideoProfile: payload => ipcRenderer.invoke("portug:video-profile:set", payload),
  relaunchApp: () => ipcRenderer.invoke("portug:app:relaunch")
}));
