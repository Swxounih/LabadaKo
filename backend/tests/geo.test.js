/**
 * Unit tests for the PSGC address directory integration
 * (node:test, no DB and no network needed).
 * Run: npm test   (from backend/)
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPsgcService, isPsgcCode } = require('../src/services/psgcService');
const {
  formatBarangayName,
  composeAddress,
  sanitizeAddressComponents,
  parseAddressComponents,
  PSGC_CODE_RE,
} = require('../src/utils/address');
const {
  buildAddressFromComponents,
  resolveDeliveryMunicipality,
  resolveZoneBarangay,
} = require('../src/services/addressService');

const REGION_CODE = '0400000000';
const PROVINCE_CODE = '0403400000';
const CITY_CODE = '0403404000';
const BARANGAY_CODE = '0403404001';
const NCR_CODE = '1300000000';
const MANILA_CODE = '1380600000';
const MANILA_BARANGAY_CODE = '1380601001';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function listPayload(data, { totalPages = 1, page = 1 } = {}) {
  return {
    data,
    meta: {
      total: data.length,
      page,
      limit: 1000,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}

// ---------------------------------------------------------------------------
// address utils
// ---------------------------------------------------------------------------

test('PSGC codes are 10 digits', () => {
  assert.equal(PSGC_CODE_RE.test('403404000'), false);
  assert.equal(isPsgcCode(CITY_CODE), true);
  assert.equal(isPsgcCode(' 0403404000 '), true);
  assert.equal(isPsgcCode('403404000'), false);
  assert.equal(isPsgcCode('04034040AB'), false);
  assert.equal(isPsgcCode(null), false);
});

test('formatBarangayName prefixes plain names but keeps existing prefixes', () => {
  assert.equal(formatBarangayName('Baclaran'), 'Brgy. Baclaran');
  assert.equal(formatBarangayName('Barangay 1'), 'Barangay 1');
  assert.equal(formatBarangayName('Brgy. San Roque'), 'Brgy. San Roque');
  assert.equal(formatBarangayName('  '), '');
  assert.equal(formatBarangayName(null), '');
});

test('composeAddress follows street, barangay, city, province/region order', () => {
  const withProvince = composeAddress({
    street: '123 Mabini St',
    barangayName: 'Baclaran',
    cityName: 'City of Cabuyao',
    provinceName: 'Laguna',
    regionName: 'Region IV-A (CALABARZON)',
  });
  assert.equal(withProvince, '123 Mabini St, Brgy. Baclaran, City of Cabuyao, Laguna');

  // Region is used when there is no province (NCR / HUCs)
  const ncr = composeAddress({
    street: '',
    barangayName: 'Barangay 1',
    cityName: 'City of Manila',
    provinceName: '',
    regionName: 'National Capital Region (NCR)',
  });
  assert.equal(ncr, 'Barangay 1, City of Manila, National Capital Region (NCR)');

  assert.equal(composeAddress({}), '');
  assert.equal(composeAddress(null), '');
});

test('sanitizeAddressComponents validates shape and clears empty input', () => {
  assert.equal(sanitizeAddressComponents(null), null);
  assert.equal(sanitizeAddressComponents({}), null);
  assert.equal(sanitizeAddressComponents({ street: '  ' }), null);

  const cleaned = sanitizeAddressComponents({
    street: ' 123 Mabini St ',
    regionCode: REGION_CODE,
    regionName: 'Region IV-A',
    provinceCode: PROVINCE_CODE,
    provinceName: 'Laguna',
    cityCode: CITY_CODE,
    cityName: 'City of Cabuyao',
    barangayCode: BARANGAY_CODE,
    barangayName: 'Baclaran',
  });
  assert.equal(cleaned.street, '123 Mabini St');
  assert.equal(cleaned.provinceCode, PROVINCE_CODE);

  // Region + city + barangay are required once anything is filled in
  assert.throws(
    () => sanitizeAddressComponents({ street: '123 Mabini St', regionCode: REGION_CODE }),
    /Select a region, city\/municipality and barangay/
  );
  assert.throws(
    () => sanitizeAddressComponents({
      regionCode: REGION_CODE,
      cityCode: CITY_CODE,
      barangayCode: 'not-a-code',
    }),
    /Invalid barangay code/
  );
  assert.throws(
    () => sanitizeAddressComponents({
      regionCode: REGION_CODE,
      provinceName: 'Laguna',
      cityCode: CITY_CODE,
      barangayCode: BARANGAY_CODE,
    }),
    /Select a province/
  );
  assert.throws(() => sanitizeAddressComponents([]), /Invalid address components/);
});

test('parseAddressComponents tolerates bad JSON and objects', () => {
  assert.equal(parseAddressComponents(null), null);
  assert.equal(parseAddressComponents('not json'), null);
  assert.equal(parseAddressComponents('[]'), null);
  assert.deepEqual(parseAddressComponents('{"barangayCode":"x"}'), { barangayCode: 'x' });
  assert.deepEqual(parseAddressComponents({ a: 1 }), { a: 1 });
});

// ---------------------------------------------------------------------------
// psgcService (mock fetch)
// ---------------------------------------------------------------------------

test('psgcService normalizes lists and follows pagination', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const parsed = new URL(url);
    const page = Number(parsed.searchParams.get('page'));
    assert.equal(parsed.searchParams.get('limit'), null);
    if (page === 1) {
      return jsonResponse(listPayload(
        [
          { code: CITY_CODE, name: 'City of Cabuyao', type: 'City' },
          { code: '0403401000', name: 'Alaminos', type: 'Mun' },
        ],
        { totalPages: 2, page: 1 }
      ));
    }
    return jsonResponse(listPayload(
      [{ code: '0403402000', name: 'Bay', type: 'Mun' }],
      { totalPages: 2, page: 2 }
    ));
  };

  const service = createPsgcService({ fetchImpl });
  const cities = await service.getCitiesByProvince(PROVINCE_CODE);

  assert.equal(calls.length, 2);
  assert.match(calls[0], /\/provinces\/0403400000\/cities-municipalities\?page=1$/);
  assert.equal(calls[0].endsWith('/'), false);
  assert.deepEqual(cities, [
    { code: CITY_CODE, name: 'City of Cabuyao', type: 'City' },
    { code: '0403401000', name: 'Alaminos', type: 'Mun' },
    { code: '0403402000', name: 'Bay', type: 'Mun' },
  ]);

  // Second call is served from cache (no new fetch)
  await service.getCitiesByProvince(PROVINCE_CODE);
  assert.equal(calls.length, 2);
});

test('psgcService normalizes barangays without type and dedupes in-flight requests', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return jsonResponse(listPayload([
      { code: MANILA_BARANGAY_CODE, name: 'Barangay 1', type: 'Barangay' },
      { code: '1380601002', name: 'Barangay 2' },
      { bad: true },
    ]));
  };
  const service = createPsgcService({ fetchImpl });
  const [a, b] = await Promise.all([
    service.getBarangaysByCity(MANILA_CODE),
    service.getBarangaysByCity(MANILA_CODE),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, [
    { code: MANILA_BARANGAY_CODE, name: 'Barangay 1' },
    { code: '1380601002', name: 'Barangay 2' },
  ]);
  assert.equal(a, b);
});

test('psgcService returns null for unknown codes (404) and caches it', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return jsonResponse({ error: { status: 404, code: 'NOT_FOUND', message: 'nope' } }, 404);
  };
  const service = createPsgcService({ fetchImpl });
  assert.equal(await service.getCodeDetails('9999999999'), null);
  assert.equal(await service.getCodeDetails('9999999999'), null);
  assert.equal(calls, 1);
  assert.equal(await service.getCodeDetails('bad'), null);
  assert.equal(calls, 1);
});

test('psgcService exposes ancestry for valid codes', async () => {
  const fetchImpl = async () => jsonResponse({
    data: {
      code: BARANGAY_CODE,
      name: 'Baclaran',
      level: 'barangay',
      regionCode: REGION_CODE,
      provinceCode: PROVINCE_CODE,
    },
    ancestry: {
      region: { code: REGION_CODE, name: 'Region IV-A (CALABARZON)' },
      province: { code: PROVINCE_CODE, name: 'Laguna' },
      cityMunicipality: { code: CITY_CODE, name: 'City of Cabuyao', type: 'City' },
      subMunicipality: null,
    },
  });
  const service = createPsgcService({ fetchImpl });
  const details = await service.getCodeDetails(BARANGAY_CODE);
  assert.equal(details.level, 'barangay');
  assert.equal(details.name, 'Baclaran');
  assert.equal(details.ancestry.region.code, REGION_CODE);
  assert.equal(details.ancestry.province.code, PROVINCE_CODE);
  assert.equal(details.ancestry.cityMunicipality.code, CITY_CODE);
  assert.equal(details.ancestry.subMunicipality, null);
});

test('psgcService turns upstream failures into 502 PSGC_UNAVAILABLE errors', async () => {
  const offline = createPsgcService({
    fetchImpl: async () => {
      throw new TypeError('fetch failed');
    },
  });
  await assert.rejects(
    () => offline.getRegions(),
    (err) => err.statusCode === 502 && err.code === 'PSGC_UNAVAILABLE'
  );

  const serverError = createPsgcService({
    fetchImpl: async () => jsonResponse({ error: 'boom' }, 500),
  });
  await assert.rejects(
    () => serverError.getRegions(),
    (err) => err.statusCode === 502 && err.code === 'PSGC_UNAVAILABLE'
  );

  const hung = createPsgcService({
    timeoutMs: 10,
    fetchImpl: (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const abort = new Error('aborted');
          abort.name = 'AbortError';
          reject(abort);
        });
      }),
  });
  await assert.rejects(
    () => hung.getRegions(),
    (err) => err.statusCode === 502 && err.code === 'PSGC_UNAVAILABLE' && /timed out/i.test(err.message)
  );
});

// ---------------------------------------------------------------------------
// addressService
// ---------------------------------------------------------------------------

function makeMockPsgc(codes) {
  return {
    async getCodeDetails(code) {
      return codes[code] ?? null;
    },
  };
}

const MOCK_CODES = {
  [BARANGAY_CODE]: {
    code: BARANGAY_CODE,
    name: 'Baclaran',
    level: 'barangay',
    ancestry: {
      region: { code: REGION_CODE, name: 'Region IV-A (CALABARZON)' },
      province: { code: PROVINCE_CODE, name: 'Laguna' },
      cityMunicipality: { code: CITY_CODE, name: 'City of Cabuyao' },
      subMunicipality: null,
    },
  },
  [CITY_CODE]: {
    code: CITY_CODE,
    name: 'City of Cabuyao',
    level: 'city',
    ancestry: {
      region: { code: REGION_CODE, name: 'Region IV-A (CALABARZON)' },
      province: { code: PROVINCE_CODE, name: 'Laguna' },
      cityMunicipality: null,
      subMunicipality: null,
    },
  },
  [MANILA_BARANGAY_CODE]: {
    code: MANILA_BARANGAY_CODE,
    name: 'Barangay 1',
    level: 'barangay',
    ancestry: {
      region: { code: NCR_CODE, name: 'National Capital Region (NCR)' },
      province: null,
      cityMunicipality: { code: MANILA_CODE, name: 'City of Manila' },
      subMunicipality: { code: '1380601000', name: 'Tondo I/II' },
    },
  },
  '1380600000': {
    code: MANILA_CODE,
    name: 'City of Manila',
    level: 'city',
    ancestry: {
      region: { code: NCR_CODE, name: 'National Capital Region (NCR)' },
      province: null,
      cityMunicipality: null,
      subMunicipality: null,
    },
  },
};

test('buildAddressFromComponents resolves names and composes the address', async () => {
  const result = await buildAddressFromComponents({
    street: '123 Mabini St',
    regionCode: REGION_CODE,
    cityCode: CITY_CODE,
    provinceCode: PROVINCE_CODE,
    barangayCode: BARANGAY_CODE,
  }, makeMockPsgc(MOCK_CODES));

  assert.equal(result.address, '123 Mabini St, Brgy. Baclaran, City of Cabuyao, Laguna');
  assert.deepEqual(result.addressComponents, {
    street: '123 Mabini St',
    regionCode: REGION_CODE,
    provinceCode: PROVINCE_CODE,
    cityCode: CITY_CODE,
    barangayCode: BARANGAY_CODE,
    regionName: 'Region IV-A (CALABARZON)',
    provinceName: 'Laguna',
    cityName: 'City of Cabuyao',
    barangayName: 'Baclaran',
  });

  // NCR / HUC: no province, region used in the composed line
  const ncr = await buildAddressFromComponents({
    regionCode: NCR_CODE,
    cityCode: MANILA_CODE,
    barangayCode: MANILA_BARANGAY_CODE,
  }, makeMockPsgc(MOCK_CODES));
  assert.equal(ncr.address, 'Barangay 1, City of Manila, National Capital Region (NCR)');
  assert.equal(ncr.addressComponents.provinceCode, null);
  assert.equal(ncr.addressComponents.provinceName, '');
});

test('buildAddressFromComponents rejects mismatched geography chains', async () => {
  const psgc = makeMockPsgc(MOCK_CODES);

  // Region mismatch (barangay belongs to Region IV-A, payload claims NCR)
  await assert.rejects(
    () => buildAddressFromComponents({
      regionCode: NCR_CODE,
      provinceCode: PROVINCE_CODE,
      cityCode: CITY_CODE,
      barangayCode: BARANGAY_CODE,
    }, psgc),
    /does not belong to the chosen region/
  );

  // City mismatch
  await assert.rejects(
    () => buildAddressFromComponents({
      regionCode: REGION_CODE,
      provinceCode: PROVINCE_CODE,
      cityCode: '0403405000',
      barangayCode: BARANGAY_CODE,
    }, psgc),
    /does not belong to the chosen city\/municipality/
  );

  // Province mismatch (barangay is in Laguna, payload claims another province)
  await assert.rejects(
    () => buildAddressFromComponents({
      regionCode: REGION_CODE,
      provinceCode: '0403500000',
      cityCode: CITY_CODE,
      barangayCode: BARANGAY_CODE,
    }, psgc),
    /does not belong to the chosen province/
  );

  // NCR barangay with a province supplied is rejected at the province check
  await assert.rejects(
    () => buildAddressFromComponents({
      regionCode: NCR_CODE,
      provinceCode: PROVINCE_CODE,
      cityCode: MANILA_CODE,
      barangayCode: MANILA_BARANGAY_CODE,
    }, psgc),
    /does not belong to the chosen province/
  );

  // Unknown code -> 404 from directory
  await assert.rejects(
    () => buildAddressFromComponents({
      regionCode: REGION_CODE,
      cityCode: CITY_CODE,
      barangayCode: '9999999999',
    }, psgc),
    /not recognized/
  );
});

test('buildAddressFromComponents fails open when the directory is unavailable', async () => {
  const down = {
    async getCodeDetails() {
      const err = new Error('down');
      err.code = 'PSGC_UNAVAILABLE';
      err.statusCode = 502;
      throw err;
    },
  };

  const result = await buildAddressFromComponents({
    street: '123 Mabini St',
    regionCode: REGION_CODE,
    regionName: 'Region IV-A (CALABARZON)',
    provinceCode: PROVINCE_CODE,
    provinceName: 'Laguna',
    cityCode: CITY_CODE,
    cityName: 'City of Cabuyao',
    barangayCode: BARANGAY_CODE,
    barangayName: 'Baclaran',
  }, down);
  assert.equal(result.address, '123 Mabini St, Brgy. Baclaran, City of Cabuyao, Laguna');

  // Names are still required to compose a readable line
  await assert.rejects(
    () => buildAddressFromComponents({
      regionCode: REGION_CODE,
      cityCode: CITY_CODE,
      barangayCode: BARANGAY_CODE,
    }, down),
    /Address names are required/
  );
});

test('resolveDeliveryMunicipality enforces the shop province / region', async () => {
  const psgc = makeMockPsgc(MOCK_CODES);
  const shop = {
    regionCode: REGION_CODE,
    provinceCode: PROVINCE_CODE,
    cityCode: CITY_CODE,
  };

  assert.deepEqual(
    await resolveDeliveryMunicipality(CITY_CODE, shop, psgc),
    { code: CITY_CODE, name: 'City of Cabuyao' }
  );

  await assert.rejects(
    () => resolveDeliveryMunicipality(MANILA_CODE, shop, psgc),
    /within your shop province/
  );

  // NCR shop has no province: region check applies
  const ncrShop = { regionCode: NCR_CODE, provinceCode: null, cityCode: MANILA_CODE };
  assert.deepEqual(
    await resolveDeliveryMunicipality(MANILA_CODE, ncrShop, psgc),
    { code: MANILA_CODE, name: 'City of Manila' }
  );
  await assert.rejects(
    () => resolveDeliveryMunicipality(CITY_CODE, ncrShop, psgc),
    /within your shop region/
  );

  // Barangay/province codes are not delivery municipalities
  await assert.rejects(
    () => resolveDeliveryMunicipality(BARANGAY_CODE, shop, psgc),
    /not recognized/
  );
  await assert.rejects(
    () => resolveDeliveryMunicipality('abc', shop, psgc),
    /Invalid delivery municipality code/
  );
});

test('zones only cover deliveries to their own barangay unless legacy', () => {
  const { matchesZoneBarangay } = require('../src/utils/delivery');
  assert.equal(matchesZoneBarangay(BARANGAY_CODE, BARANGAY_CODE), true);
  assert.equal(matchesZoneBarangay(BARANGAY_CODE, MANILA_BARANGAY_CODE), false);
  assert.equal(matchesZoneBarangay(BARANGAY_CODE, null), false);
  assert.equal(matchesZoneBarangay(BARANGAY_CODE, ''), false);
  // Legacy free-text zones are not tied to a barangay
  assert.equal(matchesZoneBarangay(null, null), true);
  assert.equal(matchesZoneBarangay(null, BARANGAY_CODE), true);
});

test('delivery street / house / unit no. is required and length-capped', () => {
  const { deliveryStreetError } = require('../src/utils/delivery');
  assert.match(deliveryStreetError(''), /Street \/ house \/ unit no\. is required/);
  assert.match(deliveryStreetError('   '), /required/);
  assert.match(deliveryStreetError(null), /required/);
  assert.equal(deliveryStreetError(' 123 Mabini St, Unit 4B '), null);
  assert.match(deliveryStreetError('x'.repeat(201)), /too long/);
  assert.equal(deliveryStreetError('x'.repeat(200)), null);
});

test('zone payload accepts barangay codes, legacy names, and partial updates', () => {
  const { validateZonePayload } = require('../src/controllers/deliveryController');

  // Barangay-based creation: official name is resolved later from PSGC
  assert.deepEqual(
    validateZonePayload({ barangayCode: BARANGAY_CODE, fee: 50, etaText: ' 1 day ' }),
    { barangayCode: BARANGAY_CODE, fee: 50, etaText: '1 day' }
  );

  // Barangay-only with zero fee defaults
  assert.deepEqual(validateZonePayload({ barangayCode: BARANGAY_CODE }), {
    barangayCode: BARANGAY_CODE,
    fee: 0,
  });

  // Explicit name alongside the code is accepted (overwritten by the official name)
  assert.deepEqual(
    validateZonePayload({ barangayCode: BARANGAY_CODE, name: 'Baclaran', fee: 40 }),
    { barangayCode: BARANGAY_CODE, name: 'Baclaran', fee: 40 }
  );

  // Legacy plain-name zone creation still works
  assert.deepEqual(validateZonePayload({ name: 'Poblacion', fee: 30 }), {
    name: 'Poblacion',
    fee: 30,
  });

  // Partial updates do not require a name or fee
  assert.deepEqual(validateZonePayload({ active: false }, { partial: true }), { active: 0 });
  assert.deepEqual(validateZonePayload({ fee: 75 }, { partial: true }), { fee: 75 });
  assert.deepEqual(validateZonePayload({ barangayCode: '' }, { partial: true }), { barangayCode: null });

  // Validation errors
  assert.throws(() => validateZonePayload({ fee: 10 }), /Zone name is required/);
  assert.throws(() => validateZonePayload({ barangayCode: 'abc' }), /Invalid barangay code/);
  assert.throws(() => validateZonePayload({ name: 'x', fee: -1 }), /Zone fee must be 0 or greater/);
  assert.throws(() => validateZonePayload({ name: 'x', sortOrder: -1 }), /Sort order/);
});

test('resolveZoneBarangay enforces the delivery municipality', async () => {
  const psgc = makeMockPsgc(MOCK_CODES);
  assert.equal(await resolveZoneBarangay(BARANGAY_CODE, CITY_CODE, psgc), 'Baclaran');
  assert.equal(await resolveZoneBarangay(MANILA_BARANGAY_CODE, MANILA_CODE, psgc), 'Barangay 1');

  await assert.rejects(
    () => resolveZoneBarangay(MANILA_BARANGAY_CODE, CITY_CODE, psgc),
    /within your delivery municipality/
  );
  await assert.rejects(
    () => resolveZoneBarangay(CITY_CODE, CITY_CODE, psgc),
    /not recognized/
  );
  await assert.rejects(
    () => resolveZoneBarangay('123', CITY_CODE, psgc),
    /Invalid barangay code/
  );

  // Directory unavailable: returns null so the caller keeps the supplied name
  const down = {
    async getCodeDetails() {
      const err = new Error('down');
      err.code = 'PSGC_UNAVAILABLE';
      throw err;
    },
  };
  assert.equal(await resolveZoneBarangay(BARANGAY_CODE, CITY_CODE, down), null);
});
