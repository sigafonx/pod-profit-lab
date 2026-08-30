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
