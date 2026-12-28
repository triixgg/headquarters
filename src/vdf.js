'use strict';
// Parser for Valve's text KeyValues format (.vdf / .acf). Keys are lower-cased,
// because Steam is inconsistent about casing between versions.
function parseVdf(text) {
  const tokens = /"((?:\\.|[^"\\])*)"|([{}])|\/\/[^\n]*|([^\s{}"]+)/g;
  const root = Object.create(null);
  const stack = [root];
  let key = null, m;
  while ((m = tokens.exec(text))) {
    if (m[2] === '{') {
      if (key === null) continue;
      const child = Object.create(null);
      stack[stack.length - 1][key] = child;
      stack.push(child);
      key = null;
    } else if (m[2] === '}') {
      if (stack.length > 1) stack.pop();
      key = null;
    } else {
      let tok = m[1] !== undefined ? m[1].replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c)) : m[3];
      if (tok === undefined) continue; // comment
      if (key === null) key = tok.toLowerCase();
      else { stack[stack.length - 1][key] = tok; key = null; }
    }
  }
  return root;
}
module.exports = { parseVdf };
