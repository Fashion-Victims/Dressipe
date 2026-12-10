import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import manifest from '../../contracts/manifest.json' with { type: 'json' };
import { validateContractIndex } from '../../contracts/index.mjs';

const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const clone = () => structuredClone(manifest);
const expectInvalid = (mutate, code) => {
  const copy = clone();
  mutate(copy);
  assert.throws(() => validateContractIndex(copy), new RegExp(code));
};

test('the manifest 1.1 index is internally consistent', () => {
  assert.equal(validateContractIndex(manifest), true);
  assert.equal(manifest.version, '1.1');
});

test('the canonical documentation publishes every type, operation and signature', () => {
  const contracts = read('../../docs/project/quality/CONTRACTS.md');
  for (const [name, shape] of Object.entries(manifest.types)) {
    assert.ok(contracts.includes(`${name} = ${shape}`), `CONTRACTS.md is missing type ${name}`);
  }
  for (const [domain, operations] of Object.entries(manifest.operations)) {
    for (const operation of operations) {
      assert.ok(contracts.includes(`\`${operation}\``), `CONTRACTS.md is missing ${domain} operation ${operation}`);
    }
  }
  for (const signature of Object.values(manifest.signatures)) {
    assert.ok(contracts.includes(signature), `CONTRACTS.md is missing signature ${signature}`);
  }
  for (const fixture of [manifest.fixtures.user, manifest.fixtures.outfit, ...manifest.fixtures.garments]) {
    assert.ok(contracts.includes(fixture), `CONTRACTS.md is missing fixture ${fixture}`);
  }
});

test('the calendar keeps the internal goal separate from the official deadline', () => {
  const contracts = read('../../docs/project/quality/CONTRACTS.md');
  const references = read('../../docs/project/quality/REFERENCES.md');
  const delivery = read('../../docs/project/quality/DELIVERY.md');
  for (const doc of [contracts, references, delivery]) {
    assert.ok(doc.includes(manifest.calendar.internalGoal), 'missing internal goal');
    assert.ok(doc.includes(manifest.calendar.officialDeadline), 'missing official deadline');
    assert.ok(doc.includes(manifest.calendar.headerDeadline), 'missing Devpost header deadline');
    assert.match(doc, /no es (el|una afirmación del) plazo oficial/i);
    assert.match(doc, /elegibilidad/i);
  }
});

test('official design, event and rules references are linked', () => {
  const contracts = read('../../docs/project/quality/CONTRACTS.md');
  const references = read('../../docs/project/quality/REFERENCES.md');
  const docs = contracts + '\n' + references;
  for (const url of Object.values(manifest.references)) {
    assert.ok(docs.includes(url), `missing reference ${url}`);
  }
  for (const key of ['design', 'event', 'rules']) {
    for (const doc of [contracts, references]) {
      assert.ok(doc.includes(manifest.references[key]), `missing ${key} reference`);
    }
  }
  assert.equal(manifest.design.reference, manifest.references.design);
});

test('a manifest without the C operations or signatures is rejected', () => {
  expectInvalid((copy) => {
    copy.operations.C = copy.operations.C.filter((operation) => operation !== 'markOutfitWorn');
  }, 'MISSING_OPERATION');
  expectInvalid((copy) => {
    delete copy.signatures.getWeather;
  }, 'MISSING_SIGNATURE');
  expectInvalid((copy) => {
    delete copy.types.WeatherRef;
  }, 'MISSING_TYPE');
});

test('a manifest with wrong routes or ownership is rejected', () => {
  expectInvalid((copy) => {
    copy.routes.outfitDetail = '/outfit/[id]';
  }, 'INVALID_ROUTE');
  expectInvalid((copy) => {
    copy.ownership.C = copy.ownership.C.filter((table) => table !== 'wear_events');
  }, 'OWNERSHIP_MISMATCH');
  expectInvalid((copy) => {
    copy.assetBuckets.C = ['look-images'];
  }, 'BUCKET_MISMATCH');
});

test('a manifest that confuses the internal goal with the official deadline is rejected', () => {
  expectInvalid((copy) => {
    copy.calendar.internalGoal = copy.calendar.officialDeadline;
    copy.calendar.internalGoalUtc = copy.calendar.officialDeadline;
  }, 'INVALID_CALENDAR');
  expectInvalid((copy) => {
    copy.calendar.notice = 'La meta interna es el plazo oficial.';
  }, 'MISSING_CALENDAR_NOTICE');
  expectInvalid((copy) => {
    copy.calendar.eligibilityNotice = 'Sin diferencias.';
  }, 'MISSING_CALENDAR_NOTICE');
  expectInvalid((copy) => {
    copy.calendar.officialSource = manifest.references.event;
  }, 'INVALID_CALENDAR');
});

test('a manifest with stale references, fixtures or version is rejected', () => {
  expectInvalid((copy) => {
    copy.references.rules = manifest.references.event;
  }, 'MISSING_REFERENCE');
  expectInvalid((copy) => {
    copy.fixtures.outfit = 'demo-outfit-old';
  }, 'MISSING_FIXTURE');
  expectInvalid((copy) => {
    copy.version = '1.0';
  }, 'INVALID_VERSION');
});
