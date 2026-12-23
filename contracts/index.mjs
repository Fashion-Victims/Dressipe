const REQUIRED_VERSION = '1.1';

const REQUIRED_ROUTES = {
  garmentDetail: '/garments/[id]',
  outfitDetail: '/outfits/[id]',
  tryon: '/tryon/[id]',
  saveLook: '/lookbook/save',
  authCallback: '/auth/callback',
  resetPassword: '/auth/reset-password',
};

const REQUIRED_ROUTE_IDS = {
  garmentDetail: 'garmentId',
  outfitDetail: 'outfitId',
  tryon: 'outfitId',
};

const REQUIRED_OWNERSHIP = {
  A: ['profiles', 'tryons'],
  B: ['garments'],
  C: ['outfits', 'outfit_items', 'wear_events', 'wear_event_items'],
  D: ['inspirations', 'looks'],
};

const REQUIRED_BUCKETS = {
  A: ['body-photos', 'tryon-images', 'avatars'],
  B: ['garment-images'],
  C: [],
  D: ['inspiration-images', 'look-images'],
};

const REQUIRED_TYPES = [
  'CityRef',
  'ProfileRef',
  'GarmentRef',
  'WeatherRef',
  'OutfitRef',
  'OutfitDraft',
  'TryonRequest',
  'TryonRef',
  'SaveLookRequest',
  'LookRef',
  'AssetRef',
  'Result',
];

const REQUIRED_OPERATIONS = {
  A: [
    'signIn',
    'signUp',
    'signOut',
    'getProfile',
    'updateProfile',
    'uploadBodyPhoto',
    'deleteBodyPhoto',
    'uploadAvatar',
    'deleteAvatar',
    'createTryon',
    'getTryon',
    'deleteAccount',
  ],
  B: [
    'listGarments',
    'getGarment',
    'createGarment',
    'updateGarment',
    'deleteGarment',
    'tagGarment',
    'listOutfitsByGarment',
  ],
  C: [
    'searchCities',
    'getWeather',
    'suggestOutfits',
    'getOutfit',
    'saveOutfit',
    'replaceGarment',
    'listOutfitsByGarment',
    'markOutfitWorn',
  ],
  D: [
    'analyzeInspiration',
    'matchInspiration',
    'saveLook',
    'listLooks',
    'getLook',
    'downloadLook',
    'shareLook',
  ],
};

const REQUIRED_SIGNATURES = [
  'searchCities',
  'getWeather',
  'listGarments',
  'getGarment',
  'getOutfit',
  'saveOutfit',
  'listOutfitsByGarment',
  'markOutfitWorn',
  'createTryon',
  'getTryon',
  'saveLook',
  'listLooks',
];

const REQUIRED_REFERENCES = {
  design: 'https://stitch.google.com/projects/7502021487195168571',
  event: 'https://hackthefashion-global-26.devpost.com/',
  rules: 'https://hackthefashion-global-26.devpost.com/rules',
};

const REQUIRED_FIXTURES = {
  user: 'demo-user-001',
  garments: ['demo-garment-top-001', 'demo-garment-bottom-001'],
  outfit: 'demo-outfit-001',
};

const REQUIRED_SCREENS = {
  A: [1, 2, 3, 12, 16],
  B: [5, 6, 7, 8],
  C: [4, 9, 10, 11],
  D: [13, 14, 15],
};

const REQUIRED_CALENDAR = {
  timezone: 'Europe/Madrid',
  internalGoal: '2026-12-30T20:00:00+01:00',
  internalGoalUtc: '2026-12-30T19:00:00Z',
  officialDeadline: '2026-12-31T23:45:00Z',
  headerDeadline: '2027-01-01T03:30:00+05:30',
  headerDeadlineUtc: '2026-12-31T22:00:00Z',
};

function fail(code, detail) {
  const error = new Error(`${code}: ${detail}`);
  error.code = code;
  throw error;
}

function requireArray(value, code, detail) {
  if (!Array.isArray(value)) fail(code, detail);
  return value;
}

function requireText(value, code, detail) {
  if (typeof value !== 'string' || value.trim() === '') fail(code, detail);
  return value;
}

export function validateContractIndex(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    fail('INVALID_MANIFEST', 'the contract index must be an object');
  }

  if (manifest.version !== REQUIRED_VERSION) {
    fail('INVALID_VERSION', `expected ${REQUIRED_VERSION}, got ${String(manifest.version)}`);
  }

  for (const [name, route] of Object.entries(REQUIRED_ROUTES)) {
    if (manifest.routes?.[name] !== route) {
      fail('INVALID_ROUTE', `${name} must be ${route}`);
    }
  }

  for (const [name, id] of Object.entries(REQUIRED_ROUTE_IDS)) {
    if (manifest.routeIds?.[name] !== id) {
      fail('INVALID_ROUTE_ID', `${name} must use ${id}`);
    }
  }

  for (const [domain, tables] of Object.entries(REQUIRED_OWNERSHIP)) {
    const owned = requireArray(
      manifest.ownership?.[domain],
      'OWNERSHIP_MISMATCH',
      `${domain} ownership must be an array`,
    );
    for (const table of tables) {
      if (!owned.includes(table)) fail('OWNERSHIP_MISMATCH', `${domain} must own ${table}`);
    }
  }

  for (const [domain, buckets] of Object.entries(REQUIRED_BUCKETS)) {
    const owned = requireArray(
      manifest.assetBuckets?.[domain],
      'BUCKET_MISMATCH',
      `${domain} buckets must be an array`,
    );
    if (owned.length !== buckets.length || !buckets.every((bucket) => owned.includes(bucket))) {
      fail('BUCKET_MISMATCH', `${domain} buckets must be ${buckets.join(', ') || 'none'}`);
    }
  }

  if (!manifest.wearEvent || manifest.wearEvent.immutable !== true) {
    fail('INVALID_WEAR_EVENT', 'wear events must be immutable');
  }
  requireArray(manifest.wearEvent.required, 'INVALID_WEAR_EVENT', 'wearEvent.required');
  for (const field of ['id', 'userId', 'outfitId', 'garmentIds', 'occurredAt', 'idempotencyKey']) {
    if (!manifest.wearEvent.required.includes(field)) {
      fail('INVALID_WEAR_EVENT', `wearEvent.required is missing ${field}`);
    }
  }
  const uniqueKey = requireArray(
    manifest.wearEvent.uniqueKey,
    'INVALID_WEAR_EVENT',
    'wearEvent.uniqueKey',
  );
  if (!uniqueKey.includes('userId') || !uniqueKey.includes('idempotencyKey')) {
    fail('INVALID_WEAR_EVENT', 'wearEvent.uniqueKey must include userId and idempotencyKey');
  }

  for (const type of REQUIRED_TYPES) {
    requireText(manifest.types?.[type], 'MISSING_TYPE', type);
  }

  for (const [domain, operations] of Object.entries(REQUIRED_OPERATIONS)) {
    const listed = requireArray(
      manifest.operations?.[domain],
      'MISSING_OPERATION',
      `${domain} operations must be an array`,
    );
    for (const operation of operations) {
      if (!listed.includes(operation)) fail('MISSING_OPERATION', `${domain} must publish ${operation}`);
    }
  }

  for (const signature of REQUIRED_SIGNATURES) {
    requireText(manifest.signatures?.[signature], 'MISSING_SIGNATURE', signature);
  }

  requireText(manifest.asyncResult, 'MISSING_ASYNC_RESULT', 'asyncResult');

  for (const [name, url] of Object.entries(REQUIRED_REFERENCES)) {
    if (manifest.references?.[name] !== url) fail('MISSING_REFERENCE', `${name} must be ${url}`);
  }

  if (manifest.design?.reference !== REQUIRED_REFERENCES.design) {
    fail('DESIGN_MISMATCH', 'design.reference must match references.design');
  }
  for (const [domain, screens] of Object.entries(REQUIRED_SCREENS)) {
    const listed = requireArray(
      manifest.design?.screensByDomain?.[domain],
      'DESIGN_MISMATCH',
      `${domain} screens must be an array`,
    );
    if (listed.length !== screens.length || !screens.every((screen) => listed.includes(screen))) {
      fail('DESIGN_MISMATCH', `${domain} screens must be ${screens.join(', ')}`);
    }
  }

  const calendar = manifest.calendar;
  if (!calendar || typeof calendar !== 'object') fail('INVALID_CALENDAR', 'calendar is required');
  for (const [field, value] of Object.entries(REQUIRED_CALENDAR)) {
    if (calendar[field] !== value) fail('INVALID_CALENDAR', `${field} must be ${value}`);
  }
  if (calendar.officialSource !== REQUIRED_REFERENCES.rules) {
    fail('INVALID_CALENDAR', 'officialSource must link the official rules');
  }

  const internal = Date.parse(calendar.internalGoal);
  const official = Date.parse(calendar.officialDeadline);
  const header = Date.parse(calendar.headerDeadline);
  if (![internal, official, header].every(Number.isFinite)) {
    fail('INVALID_CALENDAR', 'dates must be valid ISO 8601 instants');
  }
  if (Date.parse(calendar.internalGoalUtc) !== internal) {
    fail('INVALID_CALENDAR', 'internalGoalUtc must match internalGoal');
  }
  if (Date.parse(calendar.headerDeadlineUtc) !== header) {
    fail('INVALID_CALENDAR', 'headerDeadlineUtc must match headerDeadline');
  }
  if (!(internal < official)) {
    fail('INVALID_CALENDAR', 'the internal goal must be earlier than the official deadline');
  }
  requireText(calendar.notice, 'MISSING_CALENDAR_NOTICE', 'calendar.notice');
  if (!/no es el plazo oficial/i.test(calendar.notice)) {
    fail('MISSING_CALENDAR_NOTICE', 'calendar.notice must state that the goal is not the official deadline');
  }
  requireText(calendar.eligibilityNotice, 'MISSING_CALENDAR_NOTICE', 'calendar.eligibilityNotice');
  if (!/elegibilidad/i.test(calendar.eligibilityNotice)) {
    fail('MISSING_CALENDAR_NOTICE', 'calendar.eligibilityNotice must mention eligibility');
  }

  if (manifest.fixtures?.user !== REQUIRED_FIXTURES.user) {
    fail('MISSING_FIXTURE', `fixtures.user must be ${REQUIRED_FIXTURES.user}`);
  }
  const garments = requireArray(
    manifest.fixtures?.garments,
    'MISSING_FIXTURE',
    'fixtures.garments',
  );
  if (!REQUIRED_FIXTURES.garments.every((garment) => garments.includes(garment))) {
    fail('MISSING_FIXTURE', 'fixtures.garments is incomplete');
  }
  if (manifest.fixtures?.outfit !== REQUIRED_FIXTURES.outfit) {
    fail('MISSING_FIXTURE', `fixtures.outfit must be ${REQUIRED_FIXTURES.outfit}`);
  }

  return true;
}

export const contractIndexConstants = {
  version: REQUIRED_VERSION,
  routes: REQUIRED_ROUTES,
  ownership: REQUIRED_OWNERSHIP,
  buckets: REQUIRED_BUCKETS,
  types: REQUIRED_TYPES,
  operations: REQUIRED_OPERATIONS,
  signatures: REQUIRED_SIGNATURES,
  references: REQUIRED_REFERENCES,
  fixtures: REQUIRED_FIXTURES,
  screens: REQUIRED_SCREENS,
  calendar: REQUIRED_CALENDAR,
};
