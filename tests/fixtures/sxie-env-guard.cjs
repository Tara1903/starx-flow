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

if (process.env.SXIE_MEASURE_HTTP_RUNTIME === '1' && typeof process.send === 'function') {
  const { monitorEventLoopDelay } = require('node:perf_hooks');
  const eventLoop = monitorEventLoopDelay({ resolution: 10 });
  eventLoop.enable();
  process.on('message', message => {
    if (message?.type !== 'sxie-http-runtime') return;
    const memory = process.memoryUsage();
    const resources = process.resourceUsage();
    process.send({
      type: 'sxie-http-runtime',
      rssBytes: memory.rss,
      heapBytes: memory.heapUsed,
      peakRssBytes: resources.maxRSS * 1024,
      cpuMicros: resources.userCPUTime + resources.systemCPUTime,
      loopP95Ms: eventLoop.percentile(95) / 1e6,
      loopP99Ms: eventLoop.percentile(99) / 1e6,
      loopMaxMs: eventLoop.max / 1e6,
    });
  });
}

const instrumentedBinding = process.env.SXIE_VERIFY_NATIVE_PATH ?? process.env.SXIE_NATIVE_BINDING;
if (process.env.SXIE_VERIFY_NATIVE_LOAD === '1' && instrumentedBinding) {
  const canonical = file => {
    const resolved = fs.realpathSync.native(file);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  const expected = canonical(instrumentedBinding);
  const dlopen = process.dlopen;
  process.dlopen = function (...args) {
    const result = dlopen.apply(this, args);
    const [, filename] = args;
    if (canonical(filename) === expected) process.stderr.write('fixture: SXIE native addon loaded\n');
    return result;
  };
}
