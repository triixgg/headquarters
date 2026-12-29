'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const names = ['load', 'scan', 'saveUi', 'play', 'install', 'update', 'setCover', 'setExe', 'addManual', 'removeManual', 'openFolder', 'setSteamKey', 'openKeyPage', 'checkUpdates', 'installUpdate', 'look', 'saveFolder', 'removeFolder', 'epicReport', 'pickBackground', 'keepBackground', 'backgroundData', 'shop', 'openShop', 'checkGames', 'openStore'];
contextBridge.exposeInMainWorld('headquarters', {
  seeThrough: process.platform === 'win32',
  onFrame: (fn) => { ipcRenderer.on('frame', (_e, s) => fn(s)); },
  onGoto: (fn) => { ipcRenderer.on('goto', (_e, page) => fn(page)); },
  ...Object.fromEntries(names.map((n) => [n, (...a) => ipcRenderer.invoke(n, ...a)])),
  onLibrary: (fn) => { ipcRenderer.on('library', (_e, s) => fn(s)); },
});
