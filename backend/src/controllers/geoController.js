/**
 * Geo Controller
 * Read-only proxy for Philippine geographic codes (PSGC directory).
 */
const psgc = require('../services/psgcService');
const { badRequest } = require('../middleware/errorHandler');

function requireCode(code, label) {
  if (!psgc.isPsgcCode(code)) throw badRequest(`Invalid ${label} code.`);
  return String(code).trim();
}

function sendList(res, key, items) {
  res.set('Cache-Control', 'private, max-age=3600');
  res.json({ [key]: items });
}

module.exports = {
  async regions(req, res, next) {
    try {
      sendList(res, 'regions', await psgc.getRegions());
    } catch (err) {
      next(err);
    }
  },

  async provincesByRegion(req, res, next) {
    try {
      const code = requireCode(req.params.code, 'region');
      sendList(res, 'provinces', await psgc.getProvincesByRegion(code));
    } catch (err) {
      next(err);
    }
  },

  async citiesByRegion(req, res, next) {
    try {
      const code = requireCode(req.params.code, 'region');
      sendList(res, 'citiesMunicipalities', await psgc.getCitiesByRegion(code));
    } catch (err) {
      next(err);
    }
  },

  async citiesByProvince(req, res, next) {
    try {
      const code = requireCode(req.params.code, 'province');
      sendList(res, 'citiesMunicipalities', await psgc.getCitiesByProvince(code));
    } catch (err) {
      next(err);
    }
  },

  async barangaysByCity(req, res, next) {
    try {
      const code = requireCode(req.params.code, 'city/municipality');
      sendList(res, 'barangays', await psgc.getBarangaysByCity(code));
    } catch (err) {
      next(err);
    }
  },
};
