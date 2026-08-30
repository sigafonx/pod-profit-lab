import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioStore, ScenarioStorageError, MAX_RECORDS, MAX_NAME_LENGTH } from '../js/scenarios.js';
import { ALL_FIELDS } from '../js/validation.js';

function createFakeStorage(initialRaw) {
  const store = new Map();
  if (typeof initialRaw === 'string') {
    store.set('podProfitLab.savedComparisons.v1', initialRaw);
  }
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    raw(key = 'podProfitLab.savedComparisons.v1') {
      return store.has(key) ? store.get(key) : null;
    },
  };
}

function createIdSequence(prefix = 'id') {
  let counter = 0;
  return () => `${prefix}-${++counter}`;
}

function createFixedClock(startMs = Date.parse('2026-01-01T00:00:00.000Z')) {
  let current = startMs;
  return () => {
    const iso = new Date(current).toISOString();
    current += 1000;
    return iso;
  };
}

function makeScenario(overrides = {}) {
  const scenario = {};
  for (const field of ALL_FIELDS) {
    scenario[field] = '0';
  }
  return { ...scenario, ...overrides };
}

function makeStore(storage = createFakeStorage()) {
  return createScenarioStore(storage, {
    generateId: createIdSequence(),
    now: createFixedClock(),
  });
}

test('empty storage returns an empty list', () => {
  const store = makeStore();
  assert.deepStrictEqual(store.list(), []);
});

test('saving and listing one comparison', () => {
  const store = makeStore();
  const scenarioA = makeScenario({ listingPrice: '28' });
  const scenarioB = makeScenario({ listingPrice: '32' });

  const saved = store.save({ name: 'Летняя коллекция', scenarioA, scenarioB });

  assert.strictEqual(saved.name, 'Летняя коллекция');
  assert.strictEqual(saved.id, 'id-1');
  assert.strictEqual(saved.createdAt, '2026-01-01T00:00:00.000Z');
  assert.strictEqual(saved.scenarioA.listingPrice, '28');
  assert.strictEqual(saved.scenarioB.listingPrice, '32');

  const list = store.list();
  assert.strictEqual(list.length, 1);
  assert.deepStrictEqual(list[0], saved);
});

test('saving multiple comparisons preserves deterministic newest-first order', () => {
  const store = makeStore();
  store.save({ name: 'Первое', scenarioA: makeScenario(), scenarioB: makeScenario() });
  store.save({ name: 'Второе', scenarioA: makeScenario(), scenarioB: makeScenario() });
  store.save({ name: 'Третье', scenarioA: makeScenario(), scenarioB: makeScenario() });

  const list = store.list();
  assert.deepStrictEqual(
    list.map((record) => record.name),
    ['Третье', 'Второе', 'Первое']
  );
  assert.deepStrictEqual(
    list.map((record) => record.id),
    ['id-3', 'id-2', 'id-1']
  );
});

test('getById restores a record by id', () => {
  const store = makeStore();
  const saved = store.save({ name: 'Комбо', scenarioA: makeScenario({ productCost: '9.5' }), scenarioB: makeScenario() });

  const fetched = store.getById(saved.id);
  assert.deepStrictEqual(fetched, saved);
});

test('deleting removes only the selected record', () => {
  const store = makeStore();
  const first = store.save({ name: 'A', scenarioA: makeScenario(), scenarioB: makeScenario() });
  const second = store.save({ name: 'B', scenarioA: makeScenario(), scenarioB: makeScenario() });

  store.remove(first.id);

  const list = store.list();
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].id, second.id);
});

test('getById and remove throw not_found for a missing record', () => {
  const store = makeStore();
  store.save({ name: 'A', scenarioA: makeScenario(), scenarioB: makeScenario() });

  assert.throws(() => store.getById('missing-id'), (err) => err instanceof ScenarioStorageError && err.code === 'not_found');
  assert.throws(() => store.remove('missing-id'), (err) => err instanceof ScenarioStorageError && err.code === 'not_found');
});

test('comparison name is trimmed before saving', () => {
  const store = makeStore();
  const saved = store.save({ name: '   Моё сравнение   ', scenarioA: makeScenario(), scenarioB: makeScenario() });
  assert.strictEqual(saved.name, 'Моё сравнение');
});

test('empty and overlong names are rejected', () => {
  const store = makeStore();

  assert.throws(
    () => store.save({ name: '', scenarioA: makeScenario(), scenarioB: makeScenario() }),
    (err) => err instanceof ScenarioStorageError && err.code === 'invalid_name'
  );
  assert.throws(
    () => store.save({ name: '   ', scenarioA: makeScenario(), scenarioB: makeScenario() }),
    (err) => err instanceof ScenarioStorageError && err.code === 'invalid_name'
  );

  const tooLong = 'a'.repeat(MAX_NAME_LENGTH + 1);
  assert.throws(
    () => store.save({ name: tooLong, scenarioA: makeScenario(), scenarioB: makeScenario() }),
    (err) => err instanceof ScenarioStorageError && err.code === 'invalid_name'
  );

  const exactlyMax = 'a'.repeat(MAX_NAME_LENGTH);
  assert.doesNotThrow(() => store.save({ name: exactlyMax, scenarioA: makeScenario(), scenarioB: makeScenario() }));
});

test('malformed JSON is reported as corrupted without deleting the stored data', () => {
  const storage = createFakeStorage('{not valid json');
  const store = makeStore(storage);

  assert.throws(() => store.list(), (err) => err instanceof ScenarioStorageError && err.code === 'corrupted');
  assert.strictEqual(storage.raw(), '{not valid json');
});

test('unsupported schema version is reported explicitly', () => {
  const storage = createFakeStorage(JSON.stringify({ version: 999, records: [] }));
  const store = makeStore(storage);

  assert.throws(
    () => store.list(),
    (err) => err instanceof ScenarioStorageError && err.code === 'unsupported_version'
  );
});

test('a storage read failure is reported as unavailable', () => {
  const storage = {
    getItem() {
      throw new Error('access denied');
    },
    setItem() {},
  };
  const store = makeStore(storage);

  assert.throws(() => store.list(), (err) => err instanceof ScenarioStorageError && err.code === 'unavailable');
});

test('a storage write failure is reported, including quota errors', () => {
  const quotaStorage = createFakeStorage();
  quotaStorage.setItem = () => {
    const err = new Error('quota');
    err.name = 'QuotaExceededError';
    throw err;
  };
  const quotaStore = makeStore(quotaStorage);
  assert.throws(
    () => quotaStore.save({ name: 'A', scenarioA: makeScenario(), scenarioB: makeScenario() }),
    (err) => err instanceof ScenarioStorageError && err.code === 'quota_exceeded'
  );

  const failingStorage = createFakeStorage();
  failingStorage.setItem = () => {
    throw new Error('disk error');
  };
  const failingStore = makeStore(failingStorage);
  assert.throws(
    () => failingStore.save({ name: 'A', scenarioA: makeScenario(), scenarioB: makeScenario() }),
    (err) => err instanceof ScenarioStorageError && err.code === 'write_failed'
  );
});

test('the maximum record limit is enforced', () => {
  const store = makeStore();
  for (let i = 0; i < MAX_RECORDS; i += 1) {
    store.save({ name: `Сравнение ${i}`, scenarioA: makeScenario(), scenarioB: makeScenario() });
  }

  assert.throws(
    () => store.save({ name: 'Переполнение', scenarioA: makeScenario(), scenarioB: makeScenario() }),
    (err) => err instanceof ScenarioStorageError && err.code === 'limit_reached'
  );
  assert.strictEqual(store.list().length, MAX_RECORDS);
});

test('caller-provided scenario objects are not mutated', () => {
  const store = makeStore();
  const scenarioA = makeScenario({ listingPrice: '28' });
  const scenarioB = makeScenario({ listingPrice: '32' });
  const snapshotA = { ...scenarioA };
  const snapshotB = { ...scenarioB };

  store.save({ name: 'A', scenarioA, scenarioB });

  assert.deepStrictEqual(scenarioA, snapshotA);
  assert.deepStrictEqual(scenarioB, snapshotB);
});

test('mutating a returned record does not affect stored internal state', () => {
  const store = makeStore();
  const saved = store.save({ name: 'Оригинал', scenarioA: makeScenario(), scenarioB: makeScenario() });

  saved.name = 'Изменено снаружи';
  saved.scenarioA.listingPrice = '999999';

  const fetched = store.getById(saved.id);
  assert.strictEqual(fetched.name, 'Оригинал');
  assert.strictEqual(fetched.scenarioA.listingPrice, '0');

  const listed = store.list();
  listed[0].name = 'Ещё раз изменено';
  const fetchedAgain = store.getById(saved.id);
  assert.strictEqual(fetchedAgain.name, 'Оригинал');
});
