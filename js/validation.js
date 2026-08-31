export const ALL_FIELDS = [
  'listingPrice',
  'discountPercent',
  'productCost',
  'sellerShipping',
  'buyerShipping',
  'listingFee',
  'marketplaceFeePercent',
  'paymentProcessingPercent',
  'paymentProcessingFixed',
  'adPercent',
];

export const MONETARY_FIELDS = [
  'listingPrice',
  'productCost',
  'sellerShipping',
  'buyerShipping',
  'listingFee',
  'paymentProcessingFixed',
];

// plan.md section 2 marks adPercent optional; an empty field counts as 0, not as an error.
export const OPTIONAL_FIELDS = ['adPercent'];

export const PERCENT_FIELDS = [
  'discountPercent',
  'marketplaceFeePercent',
  'paymentProcessingPercent',
  'adPercent',
];

export const VALIDATION_MESSAGES = {
  required: 'Введите значение.',
  notFinite: 'Введите корректное число.',
  negative: 'Значение не может быть отрицательным.',
  percentRange: 'Введите процент от 0 до 100.',
};

const BREAK_EVEN_MESSAGES = {
  fees_exceed_revenue:
    'Цена безубыточности недостижима: суммарные процентные комиссии равны или превышают 100% выручки.',
  full_discount:
    'Цена безубыточности недостижима: при скидке 100% цена листинга не влияет на выручку.',
  profitable_at_any_price:
    'Безубыточность достигается при любой цене листинга: доставка за счёт покупателя уже покрывает все расходы.',
};

export function parseNumericInput(rawValue) {
  if (typeof rawValue !== 'string') {
    return NaN;
  }
  const normalized = rawValue.trim().replace(',', '.');
  if (normalized === '') {
    return NaN;
  }
  return Number(normalized);
}

export function validateField(fieldName, rawValue) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    if (OPTIONAL_FIELDS.includes(fieldName)) {
      return { value: 0, error: null };
    }
    return { value: null, error: VALIDATION_MESSAGES.required };
  }

  const parsed = parseNumericInput(rawValue);

  if (!Number.isFinite(parsed)) {
    return { value: null, error: VALIDATION_MESSAGES.notFinite };
  }

  if (MONETARY_FIELDS.includes(fieldName) && parsed < 0) {
    return { value: null, error: VALIDATION_MESSAGES.negative };
  }

  if (PERCENT_FIELDS.includes(fieldName) && (parsed < 0 || parsed > 100)) {
    return { value: null, error: VALIDATION_MESSAGES.percentRange };
  }

  return { value: parsed, error: null };
}

/**
 * Validates a full scenario's raw form values (fieldName -> raw string).
 * Returns normalized numeric values ready for calculateScenario, plus a
 * per-field error map. `isValid` is true only when every field passed.
 */
export function validateScenario(rawValues) {
  const values = {};
  const errors = {};

  for (const field of ALL_FIELDS) {
    const { value, error } = validateField(field, rawValues[field]);
    if (error) {
      errors[field] = error;
    } else {
      values[field] = value;
    }
  }

  return { values, errors, isValid: Object.keys(errors).length === 0 };
}

export function getBreakEvenMessage(status) {
  return BREAK_EVEN_MESSAGES[status] ?? null;
}
