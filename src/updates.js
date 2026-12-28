'use strict';
// Keeps an installed copy up to date from GitHub Releases. The address is baked in
// when GitHub builds the installer, so there is nothing to set up here.
const EVERY = 6 * 60 * 60_000;

function startUpdates({ packaged, load = () => require('electron-updater').autoUpdater, onChange, timer = setInterval }) {
  const status = { state: packaged ? 'current' : 'folder', version: null };
  const set = (state, version = status.version) => { status.state = state; status.version = version; onChange(); };
  let updater = null;
  if (packaged) {
    try { updater = load(); } catch { status.state = 'error'; }
  }
  const check = async () => {
    // Never throw away an update that's already downloading or waiting.
    if (!updater || status.state === 'downloading' || status.state === 'ready') return;
    set('checking');
    try { await updater.checkForUpdates(); } catch { if (status.state === 'checking') set('error'); }
  };
  if (updater) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true; // closing the app is enough to finish an update
    updater.on('update-available', (i) => set('downloading', i.version));
    updater.on('update-not-available', () => set('current', null));
    updater.on('update-downloaded', (i) => set('ready', i.version));
    updater.on('error', () => set('error'));
    timer(check, EVERY);
    check();
  }
  return { status, check, install: () => { if (status.state === 'ready') updater.quitAndInstall(true, true); } };
}
module.exports = { startUpdates };
