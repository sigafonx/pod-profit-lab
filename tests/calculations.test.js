import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateScenario, compareScenarios } from '../js/calculations.js';

function base(overrides = {}) {
  return {
    listingPrice: 0,
    discountPercent: 0,
    productCost: 0,
    sellerShipping: 0,
    buyerShipping: 0,
    listingFee: 0,
    marketplaceFeePercent: 0,
    paymentProcessingPercent: 0,
    paymentProcessingFixed: 0,
    adPercent: 0,
    ...overrides,
  };
}

function assertClose(actual, expected, tolerance = 1e-6, message) {
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    message ?? `expected ${actual} to be within ${tolerance} of ${expected}`
  );
}

test('realistic Comfort Colors 1717 scenario matches hand-calculated values', () => {
  const inputs = base({
    listingPrice: 28,
    discountPercent: 0,
    productCost: 9.5,
    sellerShipping: 0,
    buyerShipping: 4.5,
    listingFee: 0.2,
    marketplaceFeePercent: 6.5,
    paymentProcessingPercent: 3,
    paymentProcessingFixed: 0.25,
    adPercent: 0,
  });

  const result = calculateScenario(inputs);

  assertClose(result.finalPrice, 28);
  assertClose(result.grossRevenue, 32.5);
  assertClose(result.marketplaceFee, 2.1125);
  assertClose(result.paymentFee, 1.225);
  assertClose(result.adCost, 0);
  assertClose(result.totalFees, 3.5375);
  assertClose(result.totalCosts, 13.0375);
  assertClose(result.netProfit, 19.4625);
  assertClose(result.profitMargin, 59.884615384615387, 1e-6);
  assert.strictEqual(result.breakEvenStatus, 'available');
  assertClose(result.breakEvenRevenue, 10.9944751381215, 1e-6);
  assertClose(result.breakEvenFinalPrice, 6.4944751381215, 1e-6);
  assertClose(result.breakEvenListingPrice, 6.4944751381215, 1e-6);
});

test('zero discount leaves final price equal to listing price', () => {
  const result = calculateScenario(base({ listingPrice: 40, discountPercent: 0 }));
  assert.strictEqual(result.finalPrice, 40);
});

test('non-zero discount reduces final price proportionally', () => {
  const result = calculateScenario(base({ listingPrice: 40, discountPercent: 25 }));
  assert.strictEqual(result.finalPrice, 30);
});

test('buyer-paid shipping is added to gross revenue', () => {
  const result = calculateScenario(base({ listingPrice: 20, buyerShipping: 5 }));
  assert.strictEqual(result.grossRevenue, 25);
  assert.strictEqual(result.netProfit, 25);
});

test('advertising percentage is charged against gross revenue', () => {
  const result = calculateScenario(base({ listingPrice: 100, adPercent: 10 }));
  assert.strictEqual(result.adCost, 10);
  assert.strictEqual(result.totalFees, 10);
  assert.strictEqual(result.netProfit, 90);
});

test('zero gross revenue produces a defined margin, not NaN or Infinity', () => {
  const result = calculateScenario(base());
  assert.strictEqual(result.grossRevenue, 0);
  assert.strictEqual(result.netProfit, 0);
  assert.strictEqual(result.profitMargin, 0);
  assert.ok(Number.isFinite(result.profitMargin));
});

test('100% discount reports an explicit unavailable break-even state', () => {
  const result = calculateScenario(
    base({ listingPrice: 100, discountPercent: 100, productCost: 5 })
  );
  assert.strictEqual(result.finalPrice, 0);
  assert.strictEqual(result.breakEvenStatus, 'full_discount');
  assert.strictEqual(result.breakEvenRevenue, null);
  assert.strictEqual(result.breakEvenFinalPrice, null);
  assert.strictEqual(result.breakEvenListingPrice, null);
  assert.ok(Number.isFinite(result.netProfit));
  assert.ok(Number.isFinite(result.profitMargin));
});

test('combined percentage fees >= 100% report an explicit unavailable break-even state', () => {
  const result = calculateScenario(
    base({ listingPrice: 100, marketplaceFeePercent: 60, paymentProcessingPercent: 45 })
  );
  assert.strictEqual(result.breakEvenStatus, 'fees_exceed_revenue');
  assert.strictEqual(result.breakEvenRevenue, null);
  assert.strictEqual(result.breakEvenFinalPrice, null);
  assert.strictEqual(result.breakEvenListingPrice, null);
  assert.ok(Number.isFinite(result.netProfit));
  assert.strictEqual(result.netProfit, -5);
});

test('negative monetary input is rejected', () => {
  assert.throws(() => calculateScenario(base({ productCost: -1 })), RangeError);
  assert.throws(() => calculateScenario(base({ buyerShipping: -0.01 })), RangeError);
});

test('percentage input outside 0-100 is rejected', () => {
  assert.throws(() => calculateScenario(base({ marketplaceFeePercent: 150 })), RangeError);
  assert.throws(() => calculateScenario(base({ discountPercent: -10 })), RangeError);
});

test('NaN and Infinity inputs are rejected', () => {
  assert.throws(() => calculateScenario(base({ listingPrice: NaN })), TypeError);
  assert.throws(() => calculateScenario(base({ listingPrice: Infinity })), TypeError);
  assert.throws(() => calculateScenario(base({ productCost: -Infinity })), TypeError);
});

test('two-scenario comparison reports the higher-profit scenario and differences', () => {
  const scenarioA = base({ listingPrice: 50 });
  const scenarioB = base({ listingPrice: 30 });
  const result = compareScenarios(scenarioA, scenarioB);

  assert.strictEqual(result.scenarioA.netProfit, 50);
  assert.strictEqual(result.scenarioB.netProfit, 30);
  assert.strictEqual(result.netProfitDifference, 20);
  assert.strictEqual(result.higherNetProfitScenario, 'A');
});

test('tie comparison is reported explicitly', () => {
  const scenarioA = base({ listingPrice: 50, productCost: 10 });
  const scenarioB = base({ listingPrice: 60, productCost: 20 });
  const result = compareScenarios(scenarioA, scenarioB);

  assert.strictEqual(result.scenarioA.netProfit, 40);
  assert.strictEqual(result.scenarioB.netProfit, 40);
  assert.strictEqual(result.netProfitDifference, 0);
  assert.strictEqual(result.higherNetProfitScenario, 'tie');
});

test('input objects are not mutated', () => {
  const inputs = base({ listingPrice: 28, buyerShipping: 4.5, adPercent: 5 });
  const snapshot = JSON.parse(JSON.stringify(inputs));

  calculateScenario(inputs);

  assert.deepStrictEqual(inputs, snapshot);

  const scenarioA = base({ listingPrice: 10 });
  const scenarioB = base({ listingPrice: 20 });
  const snapshotA = JSON.parse(JSON.stringify(scenarioA));
  const snapshotB = JSON.parse(JSON.stringify(scenarioB));

  compareScenarios(scenarioA, scenarioB);

  assert.deepStrictEqual(scenarioA, snapshotA);
  assert.deepStrictEqual(scenarioB, snapshotB);
});

test('percentage fees summing to exactly 100% are reported as unreachable', () => {
  const result = calculateScenario(
    base({ listingPrice: 100, marketplaceFeePercent: 60, paymentProcessingPercent: 40 })
  );

  assert.strictEqual(result.breakEvenStatus, 'fees_exceed_revenue');
  assert.strictEqual(result.breakEvenRevenue, null);
  assert.strictEqual(result.breakEvenListingPrice, null);
  assert.ok(Number.isFinite(result.netProfit));
});

test('percentage fees summing to 100% through floating-point drift are still unreachable', () => {
  // 10.1 + 20.2 + 69.7 sums to 0.9999999999999999, not exactly 1.
  const result = calculateScenario(
    base({
      listingPrice: 100,
      marketplaceFeePercent: 10.1,
      paymentProcessingPercent: 20.2,
      adPercent: 69.7,
    })
  );

  assert.strictEqual(result.breakEvenStatus, 'fees_exceed_revenue');
  assert.strictEqual(result.breakEvenRevenue, null);
});

test('adPercent is optional and counts as 0 when it is not set', () => {
  const inputs = base({ listingPrice: 100, productCost: 10 });
  delete inputs.adPercent;

  const result = calculateScenario(inputs);

  assert.strictEqual(result.adCost, 0);
  assert.strictEqual(result.netProfit, 90);
  assert.strictEqual(result.breakEvenStatus, 'available');
  assertClose(result.breakEvenListingPrice, 10);
});

test('a null or non-object input is rejected', () => {
  assert.throws(() => calculateScenario(null), TypeError);
  assert.throws(() => calculateScenario(undefined), TypeError);
  assert.throws(() => calculateScenario('not an object'), TypeError);
  assert.throws(() => calculateScenario(42), TypeError);
});

test('seller-paid shipping is a cost, never revenue, and is counted exactly once', () => {
  const withoutShipping = calculateScenario(
    base({ listingPrice: 50, productCost: 10, marketplaceFeePercent: 10 })
  );
  const withShipping = calculateScenario(
    base({ listingPrice: 50, productCost: 10, sellerShipping: 4, marketplaceFeePercent: 10 })
  );

  // Seller shipping must not inflate revenue.
  assert.strictEqual(withShipping.grossRevenue, withoutShipping.grossRevenue);
  // It must land in total costs exactly once.
  assertClose(withShipping.totalCosts - withoutShipping.totalCosts, 4);
  assertClose(withShipping.netProfit - withoutShipping.netProfit, -4);
  // And it must raise break-even revenue by sellerShipping / (1 - percentSum).
  assertClose(withShipping.breakEvenRevenue - withoutShipping.breakEvenRevenue, 4 / 0.9);
});

test('advertising percentage raises the break-even price through percentSum', () => {
  const withoutAds = calculateScenario(base({ listingPrice: 50, productCost: 9 }));
  const withAds = calculateScenario(base({ listingPrice: 50, productCost: 9, adPercent: 10 }));

  assertClose(withoutAds.breakEvenRevenue, 9);
  assertClose(withAds.breakEvenRevenue, 10);
  assert.ok(withAds.breakEvenListingPrice > withoutAds.breakEvenListingPrice);
});

test('margin difference is reported alongside the net profit difference', () => {
  const scenarioA = base({ listingPrice: 100, productCost: 40 });
  const scenarioB = base({ listingPrice: 50, productCost: 10 });
  const result = compareScenarios(scenarioA, scenarioB);

  assertClose(result.scenarioA.profitMargin, 60);
  assertClose(result.scenarioB.profitMargin, 80);
  assertClose(result.marginDifference, -20);
  assert.strictEqual(result.higherNetProfitScenario, 'A');
});

test('margin difference is non-zero even when net profits tie', () => {
  const scenarioA = base({ listingPrice: 100, productCost: 60 });
  const scenarioB = base({ listingPrice: 50, productCost: 10 });
  const result = compareScenarios(scenarioA, scenarioB);

  assert.strictEqual(result.netProfitDifference, 0);
  assert.strictEqual(result.higherNetProfitScenario, 'tie');
  assertClose(result.marginDifference, 40 - 80);
});

test('a break-even price below zero is an explicit state, not a negative price', () => {
  // Buyer-paid shipping alone already covers every cost.
  const result = calculateScenario(base({ listingPrice: 20, buyerShipping: 5, productCost: 1 }));

  assert.strictEqual(result.breakEvenStatus, 'profitable_at_any_price');
  assert.strictEqual(result.breakEvenRevenue, null);
  assert.strictEqual(result.breakEvenFinalPrice, null);
  assert.strictEqual(result.breakEvenListingPrice, null);
  assert.ok(result.netProfit > 0);
});

test('a break-even price of exactly zero is still reported as an available price', () => {
  const result = calculateScenario(base({ listingPrice: 20, buyerShipping: 5, productCost: 5 }));

  assert.strictEqual(result.breakEvenStatus, 'available');
  assert.strictEqual(result.breakEvenFinalPrice, 0);
  assert.strictEqual(result.breakEvenListingPrice, 0);
});

test('extreme but finite inputs never yield NaN or Infinity results', () => {
  // Individually finite, but their product/sum overflows to Infinity and then NaN.
  assert.throws(
    () => calculateScenario(base({ listingPrice: 1e308, buyerShipping: 1e308 })),
    RangeError
  );

  // A large-but-safe magnitude must still compute finite results.
  const result = calculateScenario(base({ listingPrice: 1e6, productCost: 1e5, marketplaceFeePercent: 10 }));
  for (const value of [
    result.finalPrice,
    result.grossRevenue,
    result.marketplaceFee,
    result.totalFees,
    result.totalCosts,
    result.netProfit,
    result.profitMargin,
    result.breakEvenListingPrice,
  ]) {
    assert.ok(Number.isFinite(value));
  }
});

test('the calculation module returns unrounded values; rounding belongs to presentation', () => {
  const result = calculateScenario(
    base({
      listingPrice: 28,
      buyerShipping: 4.5,
      productCost: 9.5,
      listingFee: 0.2,
      marketplaceFeePercent: 6.5,
      paymentProcessingPercent: 3,
      paymentProcessingFixed: 0.25,
    })
  );

  // Full precision is preserved: the values carry more than two decimals, so a round-to-cents
  // inside the module would be visible here. Compared with a tight tolerance because binary
  // floating point makes 32.5 * 0.065 land on 2.1125000000000003, not exactly 2.1125.
  assertClose(result.marketplaceFee, 2.1125, 1e-12);
  assertClose(result.totalFees, 3.5375, 1e-12);
  assertClose(result.netProfit, 19.4625, 1e-12);

  // Explicitly NOT the cent-rounded values a presentation layer would show.
  assert.notStrictEqual(result.marketplaceFee, 2.11);
  assert.notStrictEqual(result.totalFees, 3.54);
  assert.notStrictEqual(result.netProfit, 19.46);
});
