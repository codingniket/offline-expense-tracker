'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Ellipsis,
  EllipsisVertical,
  HardDrive,
  Plus,
  ReceiptText,
  Users,
  Wallet,
  Scale,
  Undo2,
  LayoutGrid,
  UserRound,
  BadgeCheck,
} from 'lucide-react';
import { summarize, type Expense, type Group, type Ledger, type Transfer } from '../lib/ledger';
import DataPanel from './data-panel';
import { StaleSnapshot, browserStore, day, empty, money, newId, type Tracker } from '../lib/store';
import {
  Avatar,
  Confirmation,
  ExpenseForm,
  ExpenseIcon,
  GroupForm,
  Modal,
  Person,
  Tile,
} from './components';

const titles = {
  data: 'Data & backup',
  groups: 'My groups',
  create: 'New group',
  edit: 'Group settings',
  expense: 'Add expense',
  update: 'Edit expense',
  payments: 'Simplify payments',
  help: 'How it works',
  profile: 'Your profile',
  deleteGroup: 'Delete group?',
  clear: 'Clear transactions?',
  deleteExpense: 'Delete expense?',
};
type Panel = keyof typeof titles;
const blank: Ledger = { expenses: [], payments: [] };

function dateLabel(date: string) {
  if (date === day()) return 'Today';
  if (date === day(-1)) return 'Yesterday';
  return new Date(date + 'T12:00:00').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function Home() {
  const [data, setData] = useState<Tracker>(empty);
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [tab, setTab] = useState<'Expenses' | 'Balances'>('Expenses');
  const [editing, setEditing] = useState<Expense>();
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOfflineReady(true))
        .catch(() => setOfflineReady(false));
    }
  }, []);
  const revision = useRef('');
  const writing = useRef(false);
  const close = () => {
    if (!writing.current) {
      setPanel(null);
      setWarning('');
    }
  };
  useEffect(() => {
    let active = true;
    browserStore
      .load()
      .then((snapshot) => {
        if (!active) return;
        revision.current = snapshot.revision;
        setData(snapshot.data);
      })
      .catch(() => {
        if (active)
          setWarning(
            'Splitly could not open your saved records. Check browser storage permissions and reload. No records were overwritten.',
          );
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function change(next: Tracker, committed?: () => void) {
    if (writing.current || !revision.current) return;
    writing.current = true;
    setSaving(true);
    setWarning('');
    try {
      const snapshot = await browserStore.save(next, revision.current);
      revision.current = snapshot.revision;
      setData(snapshot.data);
      committed?.();
    } catch (error) {
      setWarning(
        error instanceof StaleSnapshot
          ? 'Data changed in another tab. Reload before making changes.'
          : 'Could not save changes. Check available browser storage and try again. Your previous data is unchanged.',
      );
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }
  function showDashboard() {
    setTab('Expenses');
    setSearch('');
    setPanel(null);
  }
  const { groups, ledgers, profile } = data;
  const group = groups.find((g) => g.id === data.active) ?? groups[0];
  const members = group?.members ?? [];
  const ledger = ledgers[group?.id] ?? blank;
  const { expenses, payments } = ledger;
  const hasTransactions = expenses.length > 0 || payments.length > 0;
  const { total, balances, transfers } = useMemo(
    () => summarize(members, ledger),
    [members, ledger],
  );
  const self = balances[0];
  const fmt = (n: number) => money(n, group.currency);
  const person = (id: string) => members.find((m) => m.id === id)!;
  const ordered = expenses
    .filter((e) =>
      (e.description + ' ' + person(e.payer).name)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  function select(id: string, next = data) {
    void change({ ...next, active: id }, showDashboard);
  }
  function saveGroup(g: Group) {
    const next = groups.some((x) => x.id === g.id)
      ? groups.map((x) => (x.id === g.id ? g : x))
      : [...groups, g];
    select(g.id, { ...data, groups: next });
  }
  function deleteGroup() {
    const next = groups.filter((x) => x.id !== group.id);
    const rest = { ...ledgers };
    delete rest[group.id];
    select(next[0]?.id ?? '', { ...data, groups: next, ledgers: rest });
  }
  function record(update: Partial<Ledger>, committed?: () => void) {
    void change(
      { ...data, ledgers: { ...ledgers, [group.id]: { ...ledger, ...update } } },
      committed,
    );
  }
  function saveExpense(e: Expense) {
    record(
      {
        expenses: editing
          ? expenses.map((item) => (item.id === e.id ? e : item))
          : [e, ...expenses],
      },
      showDashboard,
    );
  }
  function done(t: Transfer) {
    record({ payments: [{ ...t, id: newId(), date: day() }, ...payments] });
  }
  function openExpense(e?: Expense) {
    setEditing(e);
    setPanel(e ? 'update' : 'expense');
  }
  if (!ready)
    return (
      <main className="loading" aria-label="Loading groups">
        <span />
      </main>
    );

  if (!revision.current)
    return (
      <main className="card empty">
        <p role="alert">{warning}</p>
        <button className="btn" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  const groupList = (
    <div className="group-list">
      {groups.map((g) => (
        <button
          key={g.id}
          className="group-row"
          aria-current={group?.id === g.id}
          onClick={() => select(g.id)}
        >
          <Tile name={g.icon} />
          <span className="label">
            <b>{g.name}</b>
            <small>
              {g.members.length} {g.members.length === 1 ? 'member' : 'members'}
            </small>
          </span>
          {g.id === group?.id && <ChevronRight size={17} />}
        </button>
      ))}
      <button className="btn new" onClick={() => setPanel('create')}>
        <Plus size={18} />
        New group
      </button>
    </div>
  );

  const note = (
    <div className="note">
      <HardDrive size={16} />
      <span>
        {offlineReady ? 'Ready offline. ' : ''}Saved in this browser only. Export a backup to keep a
        separate copy.
      </span>
    </div>
  );
  const settlement = group && (
    <div aria-live="polite">
      {!!transfers.length ? (
        <>
          <p className="muted">
            Settle up in {transfers.length} {transfers.length === 1 ? 'payment' : 'payments'}. Mark
            each one done after the money changes hands.
          </p>
          {transfers.map((t) => (
            <div className="transfer" key={t.from + '-' + t.to}>
              <div>
                <strong>{person(t.from).name}</strong> <ArrowRight size={16} aria-label="pays" />{' '}
                <strong>{person(t.to).name}</strong>
                <b>{fmt(t.amount)}</b>
              </div>
              <button className="btn small" onClick={() => done(t)}>
                <Check size={16} />
                Mark as done
              </button>
            </div>
          ))}
        </>
      ) : (
        <div className="empty">
          <CircleCheck size={38} />
          <h3>{hasTransactions ? 'All settled!' : 'No payments yet'}</h3>
          <p>
            {hasTransactions
              ? 'Everyone has paid their share.'
              : 'Add a shared expense to see who owes whom.'}
          </p>
        </div>
      )}
      {!!payments.length && (
        <>
          <h3 className="subheading">Completed payments</h3>
          {payments.map((p) => (
            <div className="transfer complete" key={p.id}>
              <div>
                {person(p.from).name} paid {person(p.to).name}
                <b>{fmt(p.amount)}</b>
              </div>
              <button
                className="text-btn"
                onClick={() => record({ payments: payments.filter((x) => p.id !== x.id) })}
              >
                <Undo2 size={15} /> Undo
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
  return (
    <>
      <header className="topbar">
        <div className="frame">
          <div className="brand">
            <svg width="37" height="37" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <rect width="40" height="40" rx="12" fill="currentColor" />
              <path d="M10 12q1-3 4-3h17L20 18H8zm20 16q-1 3-4 3H9l11-9h12z" fill="#fff" />
            </svg>
            Splitly
          </div>
          <button
            className="help"
            title="Data & backup"
            aria-label="Data & backup"
            onClick={() => setPanel('data')}
          >
            <HardDrive size={18} />
            <span>Data &amp; backup</span>
          </button>
          <button className="help" aria-label="How it works" onClick={() => setPanel('help')}>
            <CircleHelp size={18} />
            <span>How it works</span>
          </button>
          <button className="profile" onClick={() => setPanel('profile')} aria-label="Your profile">
            <span className="user">
              {profile === 'You' ? <UserRound size={18} /> : profile[0].toUpperCase()}
            </span>
            <b>{profile}</b>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <main className="frame workspace">
        {warning && !panel && <p role="alert">{warning}</p>}
        {notice && (
          <div className="saved-notice" role="status">
            <CircleCheck size={17} />
            {notice}
          </div>
        )}
        <aside>
          <div className="card sidebar">
            <h2>
              My groups<span>{groups.length}</span>
            </h2>
            {groupList}
          </div>
          {note}
        </aside>
        <div className="mobile-nav">
          <button onClick={() => setPanel('groups')}>
            <LayoutGrid size={17} />
            My groups
            <ChevronDown size={16} />
          </button>
          <button onClick={() => setPanel('create')}>
            <Plus size={17} />
            New group
          </button>
        </div>
        {!group ? (
          <section className="card empty welcome">
            <Users size={44} />
            <h1>Start a group</h1>
            <p>Create a group to log expenses and settle up.</p>
            <button className="text-btn" onClick={() => setPanel('data')}>
              Data &amp; backup
            </button>
            <button className="btn primary" onClick={() => setPanel('create')}>
              <Plus size={18} /> New group
            </button>
          </section>
        ) : (
          <section className="dashboard">
            <div className="card overview">
              <div className={'banner ' + (group.icon === 'Beach' ? 'beach' : 'hills')}>
                <h1>{group.name}</h1>
                <button className="members" onClick={() => setPanel('edit')}>
                  <span>
                    {members.slice(0, 4).map((m, i) => (
                      <Avatar key={m.id} name={m.id === 'me' ? profile : m.name} index={i} />
                    ))}
                  </span>
                  {members.length} {members.length === 1 ? 'member' : 'members'}{' '}
                  <ChevronRight size={15} />
                </button>
                <button
                  className="icon settings"
                  title="Group settings"
                  aria-label="Group settings"
                  onClick={() => setPanel('edit')}
                >
                  <Ellipsis size={21} />
                </button>
              </div>
              <div className="stats">
                <div>
                  <span className="tile purple">
                    <Wallet />
                  </span>
                  <div>
                    <small>Total spent</small>
                    <b>{fmt(total)}</b>
                  </div>
                </div>
                <div>
                  <span className="tile blue">
                    <Users />
                  </span>
                  <div>
                    <small>Your share</small>
                    <b>{fmt(self.share)}</b>
                  </div>
                </div>
                <div className={self.net > 0 ? 'positive' : self.net < 0 ? 'negative' : ''}>
                  <span className={'tile ' + (self.net < 0 ? 'pink' : 'green')}>
                    {self.net > 0 ? (
                      <ArrowDownLeft />
                    ) : self.net < 0 ? (
                      <ArrowUpRight />
                    ) : (
                      <BadgeCheck />
                    )}
                  </span>
                  <div>
                    <small>
                      {self.net > 0 ? 'You get back' : self.net < 0 ? 'You owe' : 'Your balance'}
                    </small>
                    <b>{fmt(self.net)}</b>
                  </div>
                </div>
              </div>
            </div>
            <div className="toolbar">
              <nav aria-label="Group details">
                <button aria-pressed={tab === 'Expenses'} onClick={() => setTab('Expenses')}>
                  Expenses <span>{expenses.length}</span>
                </button>
                <button aria-pressed={tab === 'Balances'} onClick={() => setTab('Balances')}>
                  Balances
                </button>
              </nav>
              <div className="actions">
                <button className="btn simplify" onClick={() => setPanel('payments')}>
                  <ArrowRightLeft size={17} />
                  Simplify
                </button>
                <button className="btn primary" onClick={() => openExpense()}>
                  <Plus size={19} />
                  Add expense
                </button>
              </div>
            </div>
            {tab === 'Expenses' ? (
              <section className="activity" aria-label="Expenses">
                {expenses.length > 6 && (
                  <input
                    className="search"
                    type="search"
                    value={search}
                    aria-label="Search expenses"
                    placeholder="Search expenses"
                    onChange={(e) => setSearch(e.target.value)}
                  />
                )}
                {!ordered.length && (
                  <div className="card empty">
                    <ReceiptText size={36} />
                    <h3>{expenses.length ? 'No matching expenses' : 'No expenses yet'}</h3>
                    {expenses.length ? (
                      <button className="text-btn" onClick={() => setSearch('')}>
                        Clear search
                      </button>
                    ) : (
                      <p>Use Add expense to log the first purchase for {group.name}.</p>
                    )}
                  </div>
                )}
                {Array.from(new Set(ordered.map((e) => e.date))).map((date) => (
                  <div className="date-group" key={date}>
                    <h2>{dateLabel(date)}</h2>
                    <div className="card rows">
                      {ordered
                        .filter((e) => e.date === date)
                        .map((e) => (
                          <button className="expense" key={e.id} onClick={() => openExpense(e)}>
                            <ExpenseIcon description={e.description} />
                            <span className="label">
                              <b>{e.description}</b>
                              <small>
                                Paid by {e.payer === 'me' ? 'you' : person(e.payer).name}
                                {e.participants.length < members.length &&
                                  ` · Split by ${e.participants.length} of ${members.length}`}
                              </small>
                            </span>
                            <strong>{fmt(e.amount)}</strong>
                            <EllipsisVertical size={18} />
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </section>
            ) : (
              <section className="card balance-list">
                <h2>
                  <Scale size={19} />
                  Member balances
                </h2>
                {balances.map((b) => (
                  <div className="balance" key={b.id}>
                    <Person member={b} members={members} />
                    <small>
                      Paid {fmt(b.paid)} · Share {fmt(b.share)}
                    </small>
                    <strong className={b.net > 0 ? 'positive' : b.net < 0 ? 'negative' : ''}>
                      {b.net ? (b.net > 0 ? 'Gets back ' : 'Owes ') + fmt(b.net) : 'Settled'}
                    </strong>
                  </div>
                ))}
                <button className="text-btn" onClick={() => setPanel('payments')}>
                  View payments <ArrowRight size={16} />
                </button>
              </section>
            )}
            <div className="mobile-note">{note}</div>
          </section>
        )}
      </main>
      {panel && (
        <Modal key={panel} title={titles[panel]} close={close} busy={saving}>
          {warning && <p role="alert">{warning}</p>}
          {panel === 'data' && (
            <DataPanel
              data={data}
              replace={(next, message) =>
                void change(next, () => {
                  showDashboard();
                  setNotice(message);
                })
              }
            />
          )}
          {panel === 'groups' && groupList}
          {(panel === 'edit' || panel === 'create') && (
            <GroupForm
              group={panel === 'edit' ? group : undefined}
              locked={
                new Set(
                  panel === 'edit'
                    ? [
                        ...expenses.flatMap((e) => [e.payer, ...e.participants]),
                        ...payments.flatMap((p) => [p.from, p.to]),
                      ]
                    : [],
                )
              }
              save={saveGroup}
              reset={hasTransactions ? () => setPanel('clear') : undefined}
              remove={() => setPanel('deleteGroup')}
            />
          )}
          {(panel === 'expense' || panel === 'update') && (
            <ExpenseForm
              group={group}
              expense={editing}
              save={saveExpense}
              remove={() => setPanel('deleteExpense')}
            />
          )}
          {panel === 'payments' && settlement}
          {panel === 'deleteGroup' && (
            <Confirmation
              text={
                'Delete ' +
                group.name +
                ' and all its members and transactions? This cannot be undone.'
              }
              action="Delete group"
              confirm={deleteGroup}
              close={close}
            />
          )}
          {panel === 'clear' && (
            <Confirmation
              text={
                'Remove all expenses and payments in ' + group.name + '? Group members will stay.'
              }
              action="Clear"
              confirm={() => {
                record(blank, showDashboard);
              }}
              close={close}
            />
          )}
          {panel === 'deleteExpense' && (
            <Confirmation
              text={
                'Delete “' + editing?.description + '”? Any completed payments will still count.'
              }
              action="Delete"
              confirm={() => {
                record({ expenses: expenses.filter((e) => e.id !== editing?.id) }, showDashboard);
              }}
              close={close}
            />
          )}
          {panel === 'profile' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                change(
                  {
                    ...data,
                    profile: String(new FormData(e.currentTarget).get('profile')).trim() || 'You',
                  },
                  () => setPanel(null),
                );
              }}
            >
              <label>
                Display name
                <input name="profile" defaultValue={profile} maxLength={24} />
              </label>
              <p className="muted">
                Your initials appear in each group. Expenses and payments always refer to you as
                “You”.
              </p>
              <button className="btn primary">Save changes</button>
              <button type="button" className="text-btn" onClick={() => setPanel('data')}>
                <HardDrive size={17} />
                Data &amp; backup
              </button>
            </form>
          )}
          {panel === 'help' && (
            <div className="stack guide">
              <p>
                <b>Create a group.</b> Add names when you create the group, or tap the member list
                later. You’re always a member.
              </p>
              <p>
                <b>Log an expense.</b> Pick who paid. Everyone shares the cost equally by default.
                Use <b>Split with</b> to choose who shares this expense. Tap an expense to change
                the split.
              </p>
              <p>
                <b>Simplify.</b> See who pays whom. Make the payment outside the app, then mark it
                as done. You can undo it in the same list.
              </p>
              <p>
                <b>First visit.</b> The sample groups are yours to edit or delete. Open group
                settings to clear a group’s transactions.
              </p>
              {note}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
