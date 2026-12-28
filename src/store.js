'use strict';
const fs = require('node:fs');
const path = require('node:path');

/** Small JSON store: writes to a temp file and renames, so a crash can't truncate your data. */
class JsonStore {
  constructor(file, defaults) {
    this.file = file;
    this.data = structuredClone(defaults);
    let text = null;
    try { text = fs.readFileSync(file, 'utf8'); } catch { /* first run */ }
    if (text !== null) {
      try { Object.assign(this.data, JSON.parse(text)); }
      catch { fs.copyFileSync(file, `${file}.broken`); } // keep the unreadable file for recovery
    }
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}
module.exports = { JsonStore };
