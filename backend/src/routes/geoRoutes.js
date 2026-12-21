/**
 * Geo Routes
 * Philippine address reference data (PSGC directory proxy).
 */
const express = require('express');
const geoController = require('../controllers/geoController');

const router = express.Router();

// GET /api/geo/regions
router.get('/regions', geoController.regions);

// GET /api/geo/regions/:code/provinces
router.get('/regions/:code/provinces', geoController.provincesByRegion);

// GET /api/geo/regions/:code/cities-municipalities
router.get('/regions/:code/cities-municipalities', geoController.citiesByRegion);

// GET /api/geo/provinces/:code/cities-municipalities
router.get('/provinces/:code/cities-municipalities', geoController.citiesByProvince);

// GET /api/geo/cities-municipalities/:code/barangays
router.get('/cities-municipalities/:code/barangays', geoController.barangaysByCity);

module.exports = router;
