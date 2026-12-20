import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, parseAmount } from '../lib/ledger.ts';

const members = Array.from('ABCDEFGHIJKLMNOPQRST', (id) => ({ id, name: id }));
function split(paid, payments = []) {
  const people = members.slice(0, paid.length);
  return summarize(people, {
    expenses: paid.map((amount, i) => ({
      amount,
      payer: people[i].id,
      participants: people.map((m) => m.id),
    })),
    payments,
  });
}

test('decimal input is converted exactly and invalid amounts rejected', () => {
  assert.equal(parseAmount('12.3'), 1230);
  assert.equal(parseAmount('0.01'), 1);
  for (const v of ['0', '-4', 'abc', '1.003', '1e2', '']) assert.equal(parseAmount(v), 0);
});
test('ten people and 10,000 total, including the organizer', () => {
  const s = split([100000, 200000, 0, ...Array(7).fill(100000)]);
  assert.equal(s.total, 1000000);
  assert.deepEqual(s.transfers, [{ from: 'C', to: 'B', amount: 100000 }]);
});
test('completed payments do not count as spending or return after another expense', () => {
  const s = split([90000, 0, 60000], [{ from: 'B', to: 'A', amount: 30000 }]);
  assert.equal(s.total, 150000);
  assert.deepEqual(
    s.balances.map((b) => b.net),
    [10000, -20000, 10000],
  );
  assert.equal(s.transfers.length, 2);
});
test('members joining later only share later costs, remainder assigned once', () => {
  const s = summarize(members.slice(0, 3), {
    expenses: [
      { amount: 100, payer: 'A', participants: ['A', 'B'] },
      { amount: 100, payer: 'C', participants: ['A', 'B', 'C'] },
      { amount: 100, payer: 'C', participants: ['A', 'B', 'C'] },
    ],
    payments: [],
  });
  assert.deepEqual(
    s.balances.map((b) => b.share),
    [117, 117, 66],
  );
});
test('independent sets of balances minimize payments', () => {
  assert.equal(split([20, 17, 4, 6, 3]).transfers.length, 3);
});
test('all payments settle the group with no rounding drift', () => {
  for (const n of [1, 2, 3, 5, 10, 11, 16, 17, 20]) {
    const paid = Array.from({ length: n }, (_, i) => (i * 7883 + 331) % 9871);
    const s = split(paid);
    assert.ok(s.transfers.length < n);
    assert.ok(s.transfers.every((t) => t.amount > 0 && t.from !== t.to));
    assert.ok(split(paid, s.transfers).balances.every((b) => b.net === 0));
  }
});
