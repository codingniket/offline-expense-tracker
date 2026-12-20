export type Member = { id: string; name: string };
export type Group = { id: string; name: string; icon: string; currency: string; members: Member[] };
export type Expense = {
  id: string;
  description: string;
  amount: number;
  payer: string;
  participants: string[];
  date: string;
};
export type Transfer = { from: string; to: string; amount: number };
export type Payment = Transfer & { id: string; date: string };
export type Ledger = { expenses: Expense[]; payments: Payment[] };
export type Balance = Member & { paid: number; share: number; net: number };

export function parseAmount(input: string) {
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(input.trim())) return 0;
  const [whole, decimal = ''] = input.trim().split('.');
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}

export function summarize(members: Member[], { expenses, payments }: Ledger) {
  const balances: Balance[] = members.map((m) => ({ ...m, paid: 0, share: 0, net: 0 }));
  const people = new Map(balances.map((b) => [b.id, b]));
  // Round once for everyone who shared the same set of purchases.
  const cohorts = new Map<string, number>();
  let total = 0;
  for (const e of expenses) {
    if (!e.participants.length) throw new Error('Choose at least one member to split the expense.');
    const key = JSON.stringify(e.participants);
    cohorts.set(key, (cohorts.get(key) ?? 0) + e.amount);
    people.get(e.payer)!.paid += e.amount;
    total += e.amount;
  }
  for (const [key, amount] of cohorts) {
    const ids: string[] = JSON.parse(key);
    const each = Math.floor(amount / ids.length);
    ids.forEach((id, i) => {
      people.get(id)!.share += each + Number(i < amount % ids.length);
    });
  }
  for (const b of balances) b.net = b.paid - b.share;
  for (const p of payments) {
    people.get(p.from)!.net += p.amount;
    people.get(p.to)!.net -= p.amount;
  }
  return { total, balances, transfers: simplify(balances) };
}

// Each independent zero-sum set of k people needs at most k-1 payments.
// Find an ordering with the most zero-sum prefixes using subset DP.
// Bound the work on phones and use direct matching for larger groups.
function simplify(balances: Balance[]): Transfer[] {
  const active = balances.filter((b) => b.net !== 0);
  const result: Transfer[] = [];
  function match(group: Balance[]) {
    const remaining = group.map((b) => ({ id: b.id, net: b.net }));
    while (remaining.length) {
      remaining.sort((a, b) => a.net - b.net);
      const debtor = remaining[0];
      const creditor =
        remaining.find((b) => b.net === -debtor.net) ?? remaining[remaining.length - 1];
      const amount = Math.min(-debtor.net, creditor.net);
      result.push({ from: debtor.id, to: creditor.id, amount });
      debtor.net += amount;
      creditor.net -= amount;
      if (!creditor.net) remaining.splice(remaining.indexOf(creditor), 1);
      if (!debtor.net) remaining.shift();
    }
  }
  if (active.length > 16) {
    match(active);
    return result;
  }
  const size = 1 << active.length;
  const score = new Uint8Array(size);
  const last = new Uint8Array(size);
  const sum = new Float64Array(size);
  for (let mask = 1; mask < size; mask++) {
    const bit = mask & -mask;
    sum[mask] = sum[mask ^ bit] + active[31 - Math.clz32(bit)].net;
    let best = -1;
    for (let bits = mask; bits; bits &= bits - 1) {
      const next = bits & -bits;
      if (score[mask ^ next] > best) {
        best = score[mask ^ next];
        last[mask] = 31 - Math.clz32(next);
      }
    }
    score[mask] = best + Number(sum[mask] === 0);
  }
  let group: Balance[] = [];
  for (let mask = size - 1; mask;) {
    group.push(active[last[mask]]);
    mask ^= 1 << last[mask];
    if (sum[mask] === 0) {
      match(group);
      group = [];
    }
  }
  return result;
}
