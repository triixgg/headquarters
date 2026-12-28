'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const names = ['load', 'scan', 'saveUi', 'play', 'install', 'update', 'setCover', 'setExe', 'addManual', 'removeManual', 'openFolder', 'setSteamKey', 'openKeyPage', 'checkUpdates', 'installUpdate'];
contextBridge.exposeInMainWorld('headquarters', {
  ...Object.fromEntries(names.map((n) => [n, (...a) => ipcRenderer.invoke(n, ...a)])),
  onLibrary: (fn) => { ipcRenderer.on('library', (_e, s) => fn(s)); },
});
