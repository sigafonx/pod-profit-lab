import { calculateScenario, compareScenarios } from './calculations.js';
import { ALL_FIELDS, validateScenario, getBreakEvenMessage } from './validation.js';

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

function formatCurrency(value) {
  return currencyFormatter.format(value);
}

function formatPercent(value) {
  return percentFormatter.format(value / 100);
}

function formatPoints(value) {
  return `${pointsFormatter.format(value)} п.п.`;
}

function profitState(netProfit) {
  if (netProfit > 0) return { className: 'positive', label: 'Прибыль' };
  if (netProfit < 0) return { className: 'negative', label: 'Убыток' };
  return { className: 'neutral', label: 'Без прибыли' };
}

const form = document.getElementById('calculator-form');
const resetBtn = document.getElementById('reset-btn');
const errorSummary = document.getElementById('form-error-summary');
const errorSummaryList = document.getElementById('form-error-list');
const comparisonSummary = document.getElementById('comparison-summary');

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
  netProfitEl.textContent = `${state.label}: ${formatCurrency(result.netProfit)}`;
  netProfitEl.className = `result-value ${state.className}`;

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
    clearResults('Заполните форму корректно, чтобы увидеть расчёт.');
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
}

attachListeners();
recalcAndRender({ focusOnError: false });
