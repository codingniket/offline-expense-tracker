import { z } from 'zod';
import type { Tracker } from './store';

export const currencies: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AUD: 'A$',
  CAD: 'C$',
  AED: 'AED ',
};

const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,128}$/)
  .refine((value) => !(value in Object.prototype));
const text = (limit: number) =>
  z
    .string()
    .max(limit)
    .refine((s) => s.trim().length > 0);
const unique = (values: string[]) => new Set(values).size === values.length;
const distinctIds = (items: { id: string }[]) => unique(items.map((item) => item.id));
const member = z.strictObject({ id, name: text(32) });
const group = z.strictObject({
  id,
  name: text(48),
  currency: z.string().refine((c) => Object.hasOwn(currencies, c)),
  icon: z.enum(['Beach', 'Home', 'Friends', 'Outdoors', 'Work', 'Travel']),
  members: z
    .array(member)
    .nonempty()
    .refine(distinctIds)
    .refine(
      (ms) =>
        ms[0]?.id === 'me' &&
        ms[0].name === 'You' &&
        unique(ms.map((m) => m.name.trim().toLowerCase())),
    ),
});
const amount = z.number().int().positive();
const expense = z.strictObject({
  id,
  date: z.iso.date(),
  description: text(90),
  payer: id,
  amount: amount.max(99999999999),
  participants: z.array(id).nonempty().refine(unique),
});
const payment = z.strictObject({ id, date: z.iso.date(), from: id, to: id, amount });
const ledger = z.strictObject({
  expenses: z.array(expense).refine(distinctIds),
  payments: z.array(payment).refine(distinctIds),
});

export const trackerSchema = z
  .strictObject({
    groups: z.array(group).refine(distinctIds),
    profile: text(24),
    active: z.string(),
    ledgers: z.record(id, ledger),
  })
  .refine((state) => {
    const groups = new Map(state.groups.map((g) => [g.id, g]));
    if (groups.size ? !groups.has(state.active) : state.active !== '') return false;
    for (const [key, entries] of Object.entries(state.ledgers)) {
      const group = groups.get(key);
      if (!group) return false;
      const members = new Set(group.members.map((m) => m.id));
      let sum = 0;
      for (const e of entries.expenses) {
        if (!members.has(e.payer) || !e.participants.every((p) => members.has(p))) return false;
        sum += e.amount;
      }
      for (const p of entries.payments) {
        if (!members.has(p.from) || !members.has(p.to) || p.from === p.to) return false;
        sum += p.amount;
      }
      if (!Number.isSafeInteger(sum)) return false;
    }
    return true;
  });

const backup = z.strictObject({
  app: z.literal('Splitly'),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  data: trackerSchema,
});

export function exportBackup(data: Tracker) {
  return JSON.stringify(
    { app: 'Splitly', version: 1, exportedAt: new Date().toISOString(), data },
    null,
    2,
  );
}

export function readBackup(contents: string) {
  return backup.parse(
    JSON.parse(contents, (key, value) => {
      if (key === '__proto__') throw new Error('Invalid key');
      return value;
    }),
  );
}

// Quote every field, double embedded quotes and keep spreadsheet formulas inert.
function csvField(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\n\r]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function exportCSV(data: Tracker) {
  const rows = [
    [
      'Group',
      'Type',
      'Date',
      'Description',
      'Currency',
      'Amount',
      'Paid by',
      'Split with',
      'Paid to',
      'Group ID',
      'Transaction ID',
    ],
  ];
  for (const group of data.groups) {
    const ledger = data.ledgers[group.id];
    if (!ledger) continue;
    const people = new Map(group.members.map((m) => [m.id, m.name]));
    const name = (id: string) => people.get(id)!;
    for (const e of ledger.expenses) {
      rows.push([
        group.name,
        'Expense',
        e.date,
        e.description,
        group.currency,
        (e.amount / 100).toFixed(2),
        name(e.payer),
        e.participants.map(name).join('; '),
        '',
        group.id,
        e.id,
      ]);
    }
    for (const p of ledger.payments) {
      rows.push([
        group.name,
        'Payment',
        p.date,
        '',
        group.currency,
        (p.amount / 100).toFixed(2),
        name(p.from),
        '',
        name(p.to),
        group.id,
        p.id,
      ]);
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}
