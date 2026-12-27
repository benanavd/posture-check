// Keeps the last few photos taken with "Take photo" in a folder. The page only hands over a picture;
// which folder is used is decided here (picked in the system's own dialog), never by the page.
const fs = require('fs');
const path = require('path');

const MAX = 1000;
// Only files with exactly this kind of name are ever counted or deleted, so anything else in the
// folder, including a photo you've renamed, is left alone.
const OURS = /^Posture Check \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d(?: \(\d+\))?\.png$/;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// file: where the two settings are kept; defaultDir: the folder until another is picked
module.exports = (file, defaultDir) => {
  let dir = defaultDir, keep = 10;
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (typeof s.dir === 'string' && path.isAbsolute(s.dir)) dir = s.dir;
    if (Number.isInteger(s.keep) && s.keep >= 0 && s.keep <= MAX) keep = s.keep;
  } catch {}
  const store = () => fs.writeFileSync(file, JSON.stringify({ dir, keep }));
  const get = () => ({ dir, keep });
  return {
    get,
    setDir(d) { dir = d; store(); return get(); },
    // Lowering this deletes nothing until the next photo is saved. 0 = don't keep photos.
    setKeep(n) { keep = Math.min(MAX, Math.max(0, Math.round(Number(n) || 0))); store(); return get(); },
    makeDir() { fs.mkdirSync(dir, { recursive: true }); return dir; },
    save(data, now = new Date()) {
      if (!keep) return null;
      const png = Buffer.from(data);
      if (!png.subarray(0, 8).equals(PNG)) throw new Error('not a picture');
      fs.mkdirSync(dir, { recursive: true });
      const p = (n) => String(n).padStart(2, '0');
      const base = `Posture Check ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}.${p(now.getMinutes())}.${p(now.getSeconds())}`;
      let name;
      for (let i = 1; ; i++) {
        name = `${base}${i > 1 ? ` (${i})` : ''}.png`;
        try { fs.writeFileSync(path.join(dir, name), png, { flag: 'wx' }); break; } // never overwrites
        catch (e) { if (e.code !== 'EEXIST' || i >= 99) throw e; }
      }
      // delete the oldest beyond the number to keep, never the one just saved
      const old = fs.readdirSync(dir, { withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== name && OURS.test(f.name))
        .map((f) => ({ name: f.name, at: fs.statSync(path.join(dir, f.name)).mtimeMs }))
        .sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1))
        .slice(keep - 1);
      let removed = 0;
      for (const f of old) try { fs.unlinkSync(path.join(dir, f.name)); removed++; } catch {} // open elsewhere: next time
      return { name, removed };
    },
  };
};
