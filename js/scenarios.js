import { ALL_FIELDS } from './validation.js';

const STORAGE_KEY = 'podProfitLab.savedComparisons.v1';
const SCHEMA_VERSION = 1;
const MAX_RECORDS = 25;
const MAX_NAME_LENGTH = 60;

export class ScenarioStorageError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ScenarioStorageError';
    this.code = code;
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidScenarioShape(scenario) {
  if (!isPlainObject(scenario)) {
    return false;
  }
  return ALL_FIELDS.every((field) => typeof scenario[field] === 'string');
}

function isValidRecordShape(record) {
  return (
    isPlainObject(record) &&
    typeof record.version === 'number' &&
    typeof record.id === 'string' &&
    record.id !== '' &&
    typeof record.name === 'string' &&
    record.name !== '' &&
    typeof record.createdAt === 'string' &&
    record.createdAt !== '' &&
    isValidScenarioShape(record.scenarioA) &&
    isValidScenarioShape(record.scenarioB)
  );
}

function cloneScenario(scenario) {
  const clone = {};
  for (const field of ALL_FIELDS) {
    clone[field] = scenario[field];
  }
  return clone;
}

function cloneRecord(record) {
  return {
    version: record.version,
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    scenarioA: cloneScenario(record.scenarioA),
    scenarioB: cloneScenario(record.scenarioB),
  };
}

function isQuotaError(err) {
  return Boolean(
    err &&
      (err.name === 'QuotaExceededError' ||
        err.code === 22 ||
        err.code === 1014 ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}

function defaultGenerateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function defaultNow() {
  return new Date().toISOString();
}

/**
 * Creates a scenario-persistence store backed by any Storage-compatible object
 * (getItem/setItem). Never touches the DOM. Throws ScenarioStorageError with a
 * stable `.code` for the caller (app.js) to translate into Russian UI messages.
 */
export function createScenarioStore(storage, options = {}) {
  const generateId = options.generateId ?? defaultGenerateId;
  const now = options.now ?? defaultNow;

  function readAll() {
    let raw;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch {
      throw new ScenarioStorageError('unavailable', 'Storage is unavailable.');
    }

    if (raw === null || raw === undefined) {
      return [];
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ScenarioStorageError('corrupted', 'Stored data is not valid JSON.');
    }

    if (!isPlainObject(parsed) || typeof parsed.version !== 'number' || !Array.isArray(parsed.records)) {
      throw new ScenarioStorageError('corrupted', 'Stored data has an unexpected shape.');
    }

    if (parsed.version !== SCHEMA_VERSION) {
      throw new ScenarioStorageError('unsupported_version', `Unsupported schema version: ${parsed.version}.`);
    }

    for (const record of parsed.records) {
      if (!isValidRecordShape(record)) {
        throw new ScenarioStorageError('corrupted', 'Stored data contains an invalid record.');
      }
    }

    return parsed.records;
  }

  function writeAll(records) {
    let serialized;
    try {
      serialized = JSON.stringify({ version: SCHEMA_VERSION, records });
    } catch {
      throw new ScenarioStorageError('write_failed', 'Failed to serialize data for storage.');
    }

    try {
      storage.setItem(STORAGE_KEY, serialized);
    } catch (err) {
      if (isQuotaError(err)) {
        throw new ScenarioStorageError('quota_exceeded', 'Storage quota exceeded.');
      }
      throw new ScenarioStorageError('write_failed', 'Failed to write to storage.');
    }
  }

  function list() {
    return readAll()
      .slice()
      .reverse()
      .map(cloneRecord);
  }

  function save({ name, scenarioA, scenarioB }) {
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (trimmedName === '') {
      throw new ScenarioStorageError('invalid_name', 'Comparison name must not be empty.');
    }
    if (trimmedName.length > MAX_NAME_LENGTH) {
      throw new ScenarioStorageError('invalid_name', `Comparison name must not exceed ${MAX_NAME_LENGTH} characters.`);
    }
    if (!isValidScenarioShape(scenarioA) || !isValidScenarioShape(scenarioB)) {
      throw new ScenarioStorageError('invalid_record', 'Scenario input values are incomplete or invalid.');
    }

    const records = readAll();

    if (records.length >= MAX_RECORDS) {
      throw new ScenarioStorageError('limit_reached', `Maximum of ${MAX_RECORDS} saved comparisons reached.`);
    }

    const record = {
      version: SCHEMA_VERSION,
      id: generateId(),
      name: trimmedName,
      createdAt: now(),
      scenarioA: cloneScenario(scenarioA),
      scenarioB: cloneScenario(scenarioB),
    };

    writeAll([...records, record]);

    return cloneRecord(record);
  }

  function getById(id) {
    const record = readAll().find((item) => item.id === id);
    if (!record) {
      throw new ScenarioStorageError('not_found', `No saved comparison with id "${id}".`);
    }
    return cloneRecord(record);
  }

  function remove(id) {
    const records = readAll();
    const index = records.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new ScenarioStorageError('not_found', `No saved comparison with id "${id}".`);
    }
    writeAll(records.slice(0, index).concat(records.slice(index + 1)));
  }

  return { list, save, getById, remove };
}

export { STORAGE_KEY, SCHEMA_VERSION, MAX_RECORDS, MAX_NAME_LENGTH };
