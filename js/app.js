import { calculateScenario, compareScenarios } from './calculations.js';
import { ALL_FIELDS, validateScenario, getBreakEvenMessage } from './validation.js';
import { createScenarioStore, ScenarioStorageError, MAX_RECORDS, MAX_NAME_LENGTH } from './scenarios.js';

const SCENARIOS = ['a', 'b'];
const SCENARIO_LABELS = { a: 'Сценарий A', b: 'Сценарий B' };
const RESULT_KEYS = [
  'finalPrice',
  'grossRevenue',
  'marketplaceFee',
  'paymentFee',
  'adCost',
  'totalFees',
  'totalCosts',
  'profitMargin',
];

const currencyFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const pointsFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const netProfitFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatCurrency(value) {
  return currencyFormatter.format(value);
}

function formatPercent(value) {
  return percentFormatter.format(value / 100);
}

function formatPoints(value) {
  return `${pointsFormatter.format(value)} п.п.`;
}

function formatDate(isoString) {
  return dateFormatter.format(new Date(isoString));
}

function profitState(netProfit) {
  if (netProfit > 0) return 'positive';
  if (netProfit < 0) return 'negative';
  return 'neutral';
}

const form = document.getElementById('calculator-form');
const resetBtn = document.getElementById('reset-btn');
const errorSummary = document.getElementById('form-error-summary');
const errorSummaryList = document.getElementById('form-error-list');
const comparisonSummary = document.getElementById('comparison-summary');

const comparisonNameInput = document.getElementById('comparison-name');
const saveComparisonBtn = document.getElementById('save-comparison-btn');
const savedStatusEl = document.getElementById('saved-comparisons-status');
const savedListEl = document.getElementById('saved-comparisons-list');
const savedEmptyEl = document.getElementById('saved-comparisons-empty');

function fieldInput(scenario, field) {
  return document.getElementById(`${scenario}-${field}`);
}

function fieldErrorEl(scenario, field) {
  return document.getElementById(`${scenario}-${field}-error`);
}

function fieldLabelText(scenario, field) {
  const label = document.querySelector(`label[for="${scenario}-${field}"]`);
  return label ? label.textContent : field;
}

function collectRawValues(scenario) {
  const raw = {};
  for (const field of ALL_FIELDS) {
    raw[field] = fieldInput(scenario, field).value;
  }
  return raw;
}

function applyRawValues(scenario, values) {
  for (const field of ALL_FIELDS) {
    fieldInput(scenario, field).value = values[field];
  }
}

function renderFieldErrors(scenario, errors) {
  for (const field of ALL_FIELDS) {
    const input = fieldInput(scenario, field);
    const errorEl = fieldErrorEl(scenario, field);
    const message = errors[field] || '';
    errorEl.textContent = message;
    input.closest('.field').classList.toggle('has-error', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }
}

function buildErrorMessages(errorsByScenario) {
  const items = [];
  for (const scenario of SCENARIOS) {
    const errors = errorsByScenario[scenario] || {};
    for (const field of ALL_FIELDS) {
      if (errors[field]) {
        items.push(`${SCENARIO_LABELS[scenario]}: ${fieldLabelText(scenario, field)} — ${errors[field]}`);
      }
    }
  }
  return items;
}

function renderErrorSummary(messages, { focus = false } = {}) {
  errorSummaryList.innerHTML = '';
  for (const message of messages) {
    const li = document.createElement('li');
    li.textContent = message;
    errorSummaryList.appendChild(li);
  }

  errorSummary.hidden = messages.length === 0;

  if (messages.length > 0 && focus) {
    errorSummary.focus();
  }
}

function hideErrorSummary() {
  errorSummary.hidden = true;
  errorSummaryList.innerHTML = '';
}

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function renderResult(scenario, result) {
  setText(`${scenario}-out-finalPrice`, formatCurrency(result.finalPrice));
  setText(`${scenario}-out-grossRevenue`, formatCurrency(result.grossRevenue));
  setText(`${scenario}-out-marketplaceFee`, formatCurrency(result.marketplaceFee));
  setText(`${scenario}-out-paymentFee`, formatCurrency(result.paymentFee));
  setText(`${scenario}-out-adCost`, formatCurrency(result.adCost));
  setText(`${scenario}-out-totalFees`, formatCurrency(result.totalFees));
  setText(`${scenario}-out-totalCosts`, formatCurrency(result.totalCosts));
  setText(`${scenario}-out-profitMargin`, formatPercent(result.profitMargin));

  const state = profitState(result.netProfit);
  const netProfitEl = document.getElementById(`${scenario}-out-netProfit`);
  netProfitEl.textContent =
    state === 'neutral' ? `В ноль: ${formatCurrency(result.netProfit)}` : netProfitFormatter.format(result.netProfit);
  netProfitEl.className = `result-value ${state}`;

  const breakEvenEl = document.getElementById(`${scenario}-out-breakEven`);
  if (result.breakEvenStatus === 'available') {
    breakEvenEl.textContent = formatCurrency(result.breakEvenListingPrice);
    breakEvenEl.classList.remove('unavailable');
  } else {
    breakEvenEl.textContent = getBreakEvenMessage(result.breakEvenStatus);
    breakEvenEl.classList.add('unavailable');
  }
}

function clearResults(message) {
  comparisonSummary.textContent = message;

  for (const scenario of SCENARIOS) {
    for (const key of RESULT_KEYS) {
      setText(`${scenario}-out-${key}`, '—');
    }

    const netProfitEl = document.getElementById(`${scenario}-out-netProfit`);
    netProfitEl.textContent = '—';
    netProfitEl.className = 'result-value';

    const breakEvenEl = document.getElementById(`${scenario}-out-breakEven`);
    breakEvenEl.textContent = '—';
    breakEvenEl.classList.remove('unavailable');
  }
}

function renderComparison(comparison) {
  const { netProfitDifference, marginDifference, higherNetProfitScenario, scenarioA } = comparison;

  if (higherNetProfitScenario === 'tie') {
    comparisonSummary.textContent = `Оба сценария дают одинаковую чистую прибыль — ${formatCurrency(scenarioA.netProfit)}. Ничья.`;
    return;
  }

  const winnerLabel = higherNetProfitScenario === 'A' ? SCENARIO_LABELS.a : SCENARIO_LABELS.b;
  const profitDiff = formatCurrency(Math.abs(netProfitDifference));
  const marginDiff = formatPoints(Math.abs(marginDifference));

  comparisonSummary.textContent = `${winnerLabel} прибыльнее на ${profitDiff} (разница по марже: ${marginDiff}).`;
}

function recalcAndRender({ focusOnError = false } = {}) {
  const scenarioAValidation = validateScenario(collectRawValues('a'));
  const scenarioBValidation = validateScenario(collectRawValues('b'));

  renderFieldErrors('a', scenarioAValidation.errors);
  renderFieldErrors('b', scenarioBValidation.errors);

  const hasErrors = !scenarioAValidation.isValid || !scenarioBValidation.isValid;

  if (hasErrors) {
    const messages = buildErrorMessages({ a: scenarioAValidation.errors, b: scenarioBValidation.errors });
    renderErrorSummary(messages, { focus: focusOnError });
    clearResults('Исправьте ошибки в форме, чтобы увидеть расчёт.');
    return;
  }

  hideErrorSummary();

  try {
    const resultA = calculateScenario(scenarioAValidation.values);
    const resultB = calculateScenario(scenarioBValidation.values);
    const comparison = compareScenarios(scenarioAValidation.values, scenarioBValidation.values);

    renderResult('a', resultA);
    renderResult('b', resultB);
    renderComparison(comparison);
  } catch {
    renderErrorSummary(['Не удалось выполнить расчёт. Проверьте введённые значения.'], { focus: focusOnError });
    clearResults('Не удалось выполнить расчёт.');
  }
}

// --- Saved comparisons (localStorage persistence) ---

const STORAGE_UNAVAILABLE_MESSAGE =
  'Этот браузер не может сохранять данные на этом устройстве или в текущем режиме (например, в режиме приватного просмотра). Сохранение сравнений недоступно.';

const STORAGE_ERROR_MESSAGES = {
  unavailable: STORAGE_UNAVAILABLE_MESSAGE,
  corrupted: 'Сохранённые сравнения повреждены и не могут быть прочитаны. Данные не были удалены.',
  unsupported_version: 'Формат сохранённых сравнений не поддерживается этой версией приложения.',
  write_failed: 'Не удалось сохранить изменения. Попробуйте ещё раз.',
  quota_exceeded: 'Не удалось сохранить сравнение: в браузере закончилось место для хранения данных.',
  invalid_name: `Введите название сравнения — от 1 до ${MAX_NAME_LENGTH} символов.`,
  invalid_record: 'Форма содержит некорректные значения — сравнение не сохранено.',
  limit_reached: `Достигнут лимит сохранённых сравнений (${MAX_RECORDS}). Удалите одно из существующих, чтобы сохранить новое.`,
  not_found: 'Сохранённое сравнение не найдено — возможно, оно уже было удалено.',
};

function translateStorageError(err) {
  if (err instanceof ScenarioStorageError && STORAGE_ERROR_MESSAGES[err.code]) {
    return STORAGE_ERROR_MESSAGES[err.code];
  }
  return 'Произошла непредвиденная ошибка при работе с сохранёнными сравнениями.';
}

function getLocalStorage() {
  try {
    const storage = window.localStorage;
    const probeKey = '__pod_profit_lab_probe__';
    storage.setItem(probeKey, '1');
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

const storage = getLocalStorage();
const scenarioStore = storage ? createScenarioStore(storage) : null;

function setSavedStatus(message, kind = 'info') {
  savedStatusEl.textContent = message;
  savedStatusEl.className = `status-message status-${kind}`;
}

function buildSummaryText(record) {
  try {
    const scenarioAValidation = validateScenario(record.scenarioA);
    const scenarioBValidation = validateScenario(record.scenarioB);

    if (!scenarioAValidation.isValid || !scenarioBValidation.isValid) {
      return 'Не удалось вычислить сохранённые значения.';
    }

    const resultA = calculateScenario(scenarioAValidation.values);
    const resultB = calculateScenario(scenarioBValidation.values);

    return `${SCENARIO_LABELS.a}: ${formatCurrency(resultA.finalPrice)}, прибыль ${formatCurrency(resultA.netProfit)} · ${SCENARIO_LABELS.b}: ${formatCurrency(resultB.finalPrice)}, прибыль ${formatCurrency(resultB.netProfit)}`;
  } catch {
    return 'Не удалось вычислить сохранённые значения.';
  }
}

function buildSavedCard(record) {
  const li = document.createElement('li');
  li.className = 'saved-comparison-card';

  const header = document.createElement('div');
  header.className = 'saved-comparison-header';

  const heading = document.createElement('h3');
  heading.textContent = record.name;
  header.appendChild(heading);

  const dateEl = document.createElement('p');
  dateEl.className = 'saved-comparison-date';
  dateEl.textContent = `Сохранено: ${formatDate(record.createdAt)}`;
  header.appendChild(dateEl);

  li.appendChild(header);

  const summaryEl = document.createElement('p');
  summaryEl.className = 'saved-comparison-summary';
  summaryEl.textContent = buildSummaryText(record);
  li.appendChild(summaryEl);

  const actions = document.createElement('div');
  actions.className = 'saved-comparison-actions';

  const restoreBtn = document.createElement('button');
  restoreBtn.type = 'button';
  restoreBtn.className = 'btn btn-secondary';
  restoreBtn.textContent = 'Восстановить';
  restoreBtn.setAttribute('aria-label', `Восстановить сравнение «${record.name}»`);
  restoreBtn.addEventListener('click', () => restoreRecord(record.id));
  actions.appendChild(restoreBtn);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-danger';
  deleteBtn.textContent = 'Удалить';
  deleteBtn.setAttribute('aria-label', `Удалить сравнение «${record.name}»`);
  deleteBtn.addEventListener('click', () => deleteRecord(record.id, record.name));
  actions.appendChild(deleteBtn);

  li.appendChild(actions);

  return li;
}

function renderSavedComparisons() {
  if (!scenarioStore) {
    savedListEl.hidden = true;
    savedListEl.innerHTML = '';
    savedEmptyEl.hidden = true;
    return;
  }

  let records;
  try {
    records = scenarioStore.list();
  } catch (err) {
    savedListEl.hidden = true;
    savedListEl.innerHTML = '';
    savedEmptyEl.hidden = true;
    setSavedStatus(translateStorageError(err), 'error');
    return;
  }

  if (records.length === 0) {
    savedListEl.hidden = true;
    savedListEl.innerHTML = '';
    savedEmptyEl.hidden = false;
    return;
  }

  savedEmptyEl.hidden = true;
  savedListEl.innerHTML = '';
  for (const record of records) {
    savedListEl.appendChild(buildSavedCard(record));
  }
  savedListEl.hidden = false;
}

function saveCurrentComparison() {
  if (!scenarioStore) {
    setSavedStatus(STORAGE_UNAVAILABLE_MESSAGE, 'error');
    return;
  }

  const trimmedName = comparisonNameInput.value.trim();

  if (trimmedName === '') {
    setSavedStatus('Введите название сравнения.', 'error');
    comparisonNameInput.focus();
    return;
  }

  if (trimmedName.length > MAX_NAME_LENGTH) {
    setSavedStatus(`Название сравнения не должно превышать ${MAX_NAME_LENGTH} символов.`, 'error');
    comparisonNameInput.focus();
    return;
  }

  const scenarioAValidation = validateScenario(collectRawValues('a'));
  const scenarioBValidation = validateScenario(collectRawValues('b'));

  if (!scenarioAValidation.isValid || !scenarioBValidation.isValid) {
    setSavedStatus('Нельзя сохранить сравнение: сначала исправьте ошибки в форме.', 'error');
    recalcAndRender({ focusOnError: true });
    return;
  }

  try {
    const saved = scenarioStore.save({
      name: trimmedName,
      scenarioA: collectRawValues('a'),
      scenarioB: collectRawValues('b'),
    });
    comparisonNameInput.value = '';
    setSavedStatus(`Сравнение «${saved.name}» сохранено.`, 'success');
    renderSavedComparisons();
  } catch (err) {
    setSavedStatus(translateStorageError(err), 'error');
  }
}

function restoreRecord(id) {
  if (!scenarioStore) return;

  let record;
  try {
    record = scenarioStore.getById(id);
  } catch (err) {
    setSavedStatus(translateStorageError(err), 'error');
    return;
  }

  applyRawValues('a', record.scenarioA);
  applyRawValues('b', record.scenarioB);
  recalcAndRender({ focusOnError: false });

  setSavedStatus(`Сравнение «${record.name}» восстановлено.`, 'success');
  savedStatusEl.focus();
}

function deleteRecord(id, name) {
  if (!scenarioStore) return;

  const confirmed = window.confirm(`Удалить сохранённое сравнение «${name}»? Это действие нельзя отменить.`);
  if (!confirmed) return;

  try {
    scenarioStore.remove(id);
    setSavedStatus(`Сравнение «${name}» удалено.`, 'success');
    renderSavedComparisons();
  } catch (err) {
    setSavedStatus(translateStorageError(err), 'error');
  }
}

function attachListeners() {
  for (const scenario of SCENARIOS) {
    for (const field of ALL_FIELDS) {
      fieldInput(scenario, field).addEventListener('change', () => recalcAndRender({ focusOnError: false }));
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    recalcAndRender({ focusOnError: true });
  });

  resetBtn.addEventListener('click', () => {
    form.reset();
    recalcAndRender({ focusOnError: false });
  });

  saveComparisonBtn.addEventListener('click', saveCurrentComparison);
}

comparisonNameInput.maxLength = MAX_NAME_LENGTH;

if (!scenarioStore) {
  saveComparisonBtn.disabled = true;
  setSavedStatus(`${STORAGE_UNAVAILABLE_MESSAGE} Калькулятор продолжает работать в обычном режиме.`, 'warning');
}

attachListeners();
recalcAndRender({ focusOnError: false });
renderSavedComparisons();
