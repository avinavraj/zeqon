const mod = require('../dist/app.js');
const app = mod.default || mod;

module.exports = function handler(req, res) {
  return app(req, res);
};
