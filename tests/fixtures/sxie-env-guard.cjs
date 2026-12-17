// The integration checkout has owner environment files. Local verification
// uses explicit loopback fixtures and prevents subprocesses from reading them.
const fs = require('node:fs');
const path = require('node:path');
const { syncBuiltinESMExports } = require('node:module');

const workspace = path.resolve(__dirname, '../..');
const blocked = (file) => {
  if (typeof file !== 'string') return false;
  const resolved = path.resolve(file);
  const parent = path.dirname(resolved);
  return (process.platform === 'win32' ? parent.toLowerCase() === workspace.toLowerCase() : parent === workspace)
    && /^\.env(?:\.|$)/i.test(path.basename(resolved)) && !/\.example$/i.test(resolved);
};
const absent = () => Object.assign(new Error('Owner environment file is absent from the fixture'), { code: 'ENOENT' });

const exists = fs.existsSync;
const read = fs.readFileSync;
const readAsync = fs.promises.readFile;
fs.existsSync = function (file) { return !blocked(file) && exists.call(this, file); };
fs.readFileSync = function (file, ...options) {
  if (blocked(file)) throw absent();
  return read.call(this, file, ...options);
};
fs.promises.readFile = function (file, ...options) {
  if (blocked(file)) return Promise.reject(absent());
  return readAsync.call(this, file, ...options);
};
syncBuiltinESMExports();

if (process.env.SXIE_VERIFY_NATIVE_LOAD === '1' && process.env.SXIE_NATIVE_BINDING) {
  const canonical = file => {
    const resolved = fs.realpathSync.native(file);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  const expected = canonical(process.env.SXIE_NATIVE_BINDING);
  const dlopen = process.dlopen;
  process.dlopen = function (...args) {
    const result = dlopen.apply(this, args);
    const [, filename] = args;
    if (canonical(filename) === expected) process.stderr.write('fixture: SXIE native addon loaded\n');
    return result;
  };
}
