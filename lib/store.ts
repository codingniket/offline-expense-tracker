import Dexie, { type Table } from 'dexie';
import type { Group, Ledger, Member } from './ledger';
import { currencies, trackerSchema } from './backup';

export { currencies };

export function money(value: number, currency: string) {
  return (
    currencies[currency] +
    (Math.abs(value) / 100).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
      minimumFractionDigits: value % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}

export function day(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export type Tracker = {
  groups: Group[];
  active: string;
  ledgers: Record<string, Ledger>;
  profile: string;
};
export const empty: Tracker = { groups: [], active: '', ledgers: {}, profile: 'You' };
export const me: Member = { id: 'me', name: 'You' };
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

function examples(): Tracker {
  const groups: Group[] = [
    {
      id: 'goa',
      name: 'Goa Trip',
      icon: 'Beach',
      currency: 'INR',
      members: [
        me,
        { id: 'a', name: 'Arjun' },
        { id: 'p', name: 'Priya' },
        { id: 'r', name: 'Rohan' },
      ],
    },
    {
      id: 'home',
      name: 'Flatmates',
      icon: 'Home',
      currency: 'INR',
      members: [me, { id: 'n', name: 'Neha' }, { id: 'v', name: 'Vikram' }],
    },
    {
      id: 'weekend',
      name: 'Weekend Crew',
      icon: 'Friends',
      currency: 'INR',
      members: [
        me,
        { id: 's', name: 'Sam' },
        { id: 'd', name: 'Diya' },
        { id: 'k', name: 'Kabir' },
        { id: 'j', name: 'Jay' },
      ],
    },
  ];
  const participants = groups[0].members.map((m) => m.id);
  const expenses = (
    [
      ['Dinner at Fisherman’s Wharf', 2480, 'p', 0],
      ['Scooter rentals', 1200, 'r', 0],
      ['Villa booking', 4800, 'me', -1],
      ['Beach shack lunch', 1600, 'a', -1],
      ['Airport cab', 2400, 'a', -2],
    ] as const
  ).map(([description, amount, payer, offset], i) => ({
    id: 'example' + i,
    description,
    amount: amount * 100,
    payer,
    date: day(offset),
    participants,
  }));
  return { ...empty, active: 'goa', groups, ledgers: { goa: { expenses, payments: [] } } };
}

// A revision check and the write run in one IndexedDB transaction. An older
// tab can never overwrite a restore, a reset, or another tab's changes.
type Snapshot = { revision: string; data: Tracker };
export interface TrackerStore {
  load(): Promise<Snapshot>;
  save(data: Tracker, revision: string): Promise<Snapshot>;
}

const legacyKey = 'splitly.groups.v1';
const db = new Dexie('splitly');
db.version(1).stores({ snapshots: '' });
const snapshots: Table<Snapshot, string> = db.table('snapshots');
const key = 'current';

export class StaleSnapshot extends Error {}

export const browserStore: TrackerStore = {
  async load() {
    const snapshot = await db.transaction('rw', snapshots, async () => {
      const current = await snapshots.get(key);
      if (current) return { revision: current.revision, data: trackerSchema.parse(current.data) };
      const legacy = localStorage.getItem(legacyKey);
      const data =
        legacy === null ? examples() : trackerSchema.parse({ ...JSON.parse(legacy), ledgers: {} });
      const initial = { revision: newId(), data };
      await snapshots.add(initial, key);
      return initial;
    });
    // Only discard the old key after a successful commit.
    try {
      localStorage.removeItem(legacyKey);
    } catch {
      /* IndexedDB remains authoritative. */
    }
    return snapshot;
  },
  async save(data, revision) {
    const next = { revision: newId(), data };
    await db.transaction('rw', snapshots, async () => {
      const current = await snapshots.get(key);
      if (current?.revision !== revision) throw new StaleSnapshot();
      await snapshots.put(next, key);
    });
    return next;
  },
};
