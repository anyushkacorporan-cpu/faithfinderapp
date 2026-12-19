import test from 'node:test';
import assert from 'node:assert/strict';
import {
  priceBreakdown, refundAmount, refundShortfall,
} from './ticketPricing.ts';

test("an approved refund returns the ticket price and the service fee", () => {
  // A $25 ticket: the buyer pays $27.40, gets $26.30 back, and is out only
  // Stripe's $1.10.
  const b = priceBreakdown(25, 1);
  assert.equal(b.total, 27.40);
  assert.equal(refundAmount(b, 'approved'), 26.30);
  assert.equal(refundShortfall(b, 'approved'), 1.10);
});

test("a cancelled event returns absolutely everything", () => {
  const b = priceBreakdown(25, 1);
  assert.equal(refundAmount(b, 'cancelled'), b.total);
  assert.equal(refundShortfall(b, 'cancelled'), 0);
});

test("the only difference between the two is Stripe's cut", () => {
  // Stated as a law rather than checked at one price, because this is the
  // whole design: our fee always comes back, Stripe's never does.
  for (const price of [1, 5, 9.99, 25, 100, 499.95]) {
    for (const qty of [1, 2, 7]) {
      const b = priceBreakdown(price, qty);
      const diff = +(refundAmount(b, 'cancelled') - refundAmount(b, 'approved')).toFixed(2);
      assert.equal(diff, b.processingFee,
        `$${price} x${qty}: difference was ${diff}, processing fee is ${b.processingFee}`);
    }
  }
});

test("giving back our own fee costs the platform nothing", () => {
  // The refund comes off our balance; the ticket price is reversed off the
  // organiser's. What is left over is the service fee we collected and gave
  // back. If this is ever non-zero, FourCircle is paying for refunds.
  for (const price of [1, 5, 25, 100]) {
    const b = priceBreakdown(price, 1);
    const outOfPlatformPocket =
      +(refundAmount(b, 'approved') - b.subtotal - b.platformFee).toFixed(2);
    // Under half a cent, not exactly zero. Floating point here produces -0
    // as readily as 0, and assert.equal tells those apart while a bank
    // would not. What matters is that nothing is owed in either direction.
    assert.ok(Math.abs(outOfPlatformPocket) < 0.005,
      `at $${price}: platform is out ${outOfPlatformPocket}`);
  }
});

test("a cancellation DOES cost the platform, and that is deliberate", () => {
  // Stripe does not return its fee, so refunding it is real money out. Worth
  // a test so nobody "fixes" it later without meaning to.
  const b = priceBreakdown(25, 1);
  const cost = +(refundAmount(b, 'cancelled') - b.subtotal - b.platformFee).toFixed(2);
  assert.equal(cost, b.processingFee);
  assert.ok(cost > 0);
});

test("a free ticket refunds nothing, either way", () => {
  const b = priceBreakdown(0, 3);
  assert.equal(refundAmount(b, 'approved'), 0);
  assert.equal(refundAmount(b, 'cancelled'), 0);
});

test("nobody is ever refunded more than they paid", () => {
  for (const price of [0.5, 1, 3.33, 25, 100, 1000]) {
    for (const qty of [1, 2, 10]) {
      const b = priceBreakdown(price, qty);
      for (const kind of ['approved', 'cancelled'] as const) {
        assert.ok(refundAmount(b, kind) <= b.total + 0.001,
          `$${price} x${qty} ${kind}: ${refundAmount(b, kind)} > ${b.total}`);
      }
    }
  }
});

test("quantity scales the service fee, not just the ticket", () => {
  // The service fee is per ticket, so refunding four tickets returns four
  // service fees. Getting this wrong would under-refund every group booking.
  const one = priceBreakdown(20, 1);
  const four = priceBreakdown(20, 4);
  assert.equal(four.platformFee, +(one.platformFee * 4).toFixed(2));
  assert.equal(refundAmount(four, 'approved'), +(four.subtotal + four.platformFee).toFixed(2));
});
