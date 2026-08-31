const REQUIRED_NUMERIC_FIELDS = [
  'listingPrice',
  'discountPercent',
  'productCost',
  'sellerShipping',
  'buyerShipping',
  'listingFee',
  'marketplaceFeePercent',
  'paymentProcessingPercent',
  'paymentProcessingFixed',
];

// plan.md section 2 lists adPercent as optional and defines adCost as 0 when it is not set.
const OPTIONAL_NUMERIC_FIELDS = ['adPercent'];

// Percentage inputs are decimals, so an exact `=== 1` comparison is unreliable: 10.1 + 20.2 + 69.7
// sums to 0.9999999999999999. Anything within this tolerance of 100% counts as consuming all revenue.
const PERCENT_SUM_TOLERANCE = 1e-9;

const NUMERIC_RESULT_FIELDS = [
  'finalPrice',
  'grossRevenue',
  'marketplaceFee',
  'paymentFee',
  'adCost',
  'totalFees',
  'totalCosts',
  'netProfit',
  'profitMargin',
];

const NULLABLE_RESULT_FIELDS = [
  'breakEvenRevenue',
  'breakEvenFinalPrice',
  'breakEvenListingPrice',
];

const NON_NEGATIVE_FIELDS = [
  'listingPrice',
  'productCost',
  'sellerShipping',
  'buyerShipping',
  'listingFee',
  'paymentProcessingFixed',
];

const PERCENT_FIELDS = [
  'discountPercent',
  'marketplaceFeePercent',
  'paymentProcessingPercent',
  'adPercent',
];

function validateInputs(inputs) {
  if (inputs === null || typeof inputs !== 'object') {
    throw new TypeError('Scenario inputs must be an object.');
  }

  for (const field of REQUIRED_NUMERIC_FIELDS) {
    const value = inputs[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError(`"${field}" must be a finite number.`);
    }
  }

  for (const field of OPTIONAL_NUMERIC_FIELDS) {
    const value = inputs[field];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError(`"${field}" must be a finite number when it is set.`);
    }
  }

  for (const field of NON_NEGATIVE_FIELDS) {
    if (inputs[field] < 0) {
      throw new RangeError(`"${field}" must not be negative.`);
    }
  }

  for (const field of PERCENT_FIELDS) {
    if (inputs[field] === undefined || inputs[field] === null) {
      continue;
    }
    if (inputs[field] < 0 || inputs[field] > 100) {
      throw new RangeError(`"${field}" must be between 0 and 100.`);
    }
  }
}

/**
 * Guards the contract that no NaN/Infinity ever leaves this module: finite inputs can still
 * overflow to Infinity (and then NaN via Infinity * 0) at extreme magnitudes.
 */
function assertFiniteResults(result) {
  for (const field of NUMERIC_RESULT_FIELDS) {
    if (!Number.isFinite(result[field])) {
      throw new RangeError(`Calculated "${field}" is not a finite number; inputs are too large.`);
    }
  }

  for (const field of NULLABLE_RESULT_FIELDS) {
    if (result[field] !== null && !Number.isFinite(result[field])) {
      throw new RangeError(`Calculated "${field}" is not a finite number; inputs are too large.`);
    }
  }
}

/**
 * Calculates full profitability results for one pricing scenario.
 * Pure function: no DOM, storage, formatting, or rounding — the caller owns presentation.
 */
export function calculateScenario(inputs) {
  validateInputs(inputs);

  const {
    listingPrice,
    discountPercent,
    productCost,
    sellerShipping,
    buyerShipping,
    listingFee,
    marketplaceFeePercent,
    paymentProcessingPercent,
    paymentProcessingFixed,
  } = inputs;

  // Optional per plan.md section 2: an unset advertising percentage contributes 0.
  const adPercent = inputs.adPercent ?? 0;

  const finalPrice = listingPrice * (1 - discountPercent / 100);
  const grossRevenue = finalPrice + buyerShipping;
  const marketplaceFee = grossRevenue * (marketplaceFeePercent / 100);
  const paymentFee = grossRevenue * (paymentProcessingPercent / 100) + paymentProcessingFixed;
  const adCost = grossRevenue * (adPercent / 100);
  const totalFees = listingFee + marketplaceFee + paymentFee + adCost;
  const totalCosts = productCost + sellerShipping + totalFees;
  const netProfit = grossRevenue - totalCosts;
  // Margin is defined as 0 at zero revenue rather than NaN/Infinity from a 0/0 or x/0 division.
  const profitMargin = grossRevenue === 0 ? 0 : (netProfit / grossRevenue) * 100;

  const percentSum = (marketplaceFeePercent + paymentProcessingPercent + adPercent) / 100;
  const fixedCosts = productCost + sellerShipping + listingFee + paymentProcessingFixed;

  let breakEvenStatus;
  let breakEvenRevenue = null;
  let breakEvenFinalPrice = null;
  let breakEvenListingPrice = null;

  if (percentSum >= 1 - PERCENT_SUM_TOLERANCE) {
    // Percentage fees alone would consume all revenue; no price makes this profitable.
    breakEvenStatus = 'fees_exceed_revenue';
  } else if (discountPercent >= 100) {
    // Final price is always 0 regardless of listing price, so listing price can't reach break-even.
    breakEvenStatus = 'full_discount';
  } else {
    const revenueAtBreakEven = fixedCosts / (1 - percentSum);
    const finalPriceAtBreakEven = revenueAtBreakEven - buyerShipping;

    if (finalPriceAtBreakEven < 0) {
      // Buyer-paid shipping alone already covers every cost, so any listing price >= 0 clears
      // break-even. Reporting the negative algebraic root as a price would be misleading.
      breakEvenStatus = 'profitable_at_any_price';
    } else {
      breakEvenRevenue = revenueAtBreakEven;
      breakEvenFinalPrice = finalPriceAtBreakEven;
      breakEvenListingPrice = finalPriceAtBreakEven / (1 - discountPercent / 100);
      breakEvenStatus = 'available';
    }
  }

  const result = {
    finalPrice,
    grossRevenue,
    marketplaceFee,
    paymentFee,
    adCost,
    totalFees,
    totalCosts,
    netProfit,
    profitMargin,
    breakEvenRevenue,
    breakEvenFinalPrice,
    breakEvenListingPrice,
    breakEvenStatus,
  };

  assertFiniteResults(result);

  return result;
}

/**
 * Calculates two scenarios and reports their difference and which one wins on net profit.
 */
export function compareScenarios(scenarioAInputs, scenarioBInputs) {
  const scenarioA = calculateScenario(scenarioAInputs);
  const scenarioB = calculateScenario(scenarioBInputs);

  const netProfitDifference = scenarioA.netProfit - scenarioB.netProfit;
  const marginDifference = scenarioA.profitMargin - scenarioB.profitMargin;

  let higherNetProfitScenario;
  if (scenarioA.netProfit > scenarioB.netProfit) {
    higherNetProfitScenario = 'A';
  } else if (scenarioB.netProfit > scenarioA.netProfit) {
    higherNetProfitScenario = 'B';
  } else {
    higherNetProfitScenario = 'tie';
  }

  return {
    scenarioA,
    scenarioB,
    netProfitDifference,
    marginDifference,
    higherNetProfitScenario,
  };
}
