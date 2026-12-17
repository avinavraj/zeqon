const mod = require('../server/dist/app.js');
const app = mod.default || mod;

module.exports = function handler(req, res) {
  if (req.url) {
    const parsed = new URL(req.url, 'http://localhost');
    if (parsed.searchParams.has('__path')) {
      const subPath = parsed.searchParams.get('__path') || '';
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${subPath}` + (qs ? `?${qs}` : '');
    }
  }
  return app(req, res);
};
