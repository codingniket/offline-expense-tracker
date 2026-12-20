import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  CarFront,
  BedDouble,
  House,
  TreePalm,
  Users,
  Tent,
  ChevronDown,
  Utensils,
  Plane,
  Receipt,
  Plus,
  X,
  Check,
  Trash2,
  BriefcaseBusiness,
  type LucideIcon,
} from 'lucide-react';
import { parseAmount, type Expense, type Group, type Member } from '../lib/ledger';
import { currencies, day, me, money, newId } from '../lib/store';

type IconMap = Record<string, [LucideIcon, string]>;
export const groups: IconMap = {
  Beach: [TreePalm, 'purple'],
  Home: [House, 'orange'],
  Friends: [Users, 'blue'],
  Outdoors: [Tent, 'green'],
  Work: [BriefcaseBusiness, 'pink'],
  Travel: [Plane, 'purple'],
};
export function ExpenseIcon({ description }: { description: string }) {
  if (/\b(dinner|breakfast|lunch|food|meal|brunch)\b/i.test(description))
    return (
      <span className="tile orange">
        <Utensils size={21} />
      </span>
    );
  if (/\b(cab|taxi|scooter|car|bus|uber)\b/i.test(description))
    return (
      <span className="tile blue">
        <CarFront size={21} />
      </span>
    );
  if (/\b(hotel|villa|stay|hostel)\b/i.test(description))
    return (
      <span className="tile purple">
        <BedDouble size={21} />
      </span>
    );
  return (
    <span className="tile blue">
      <Receipt size={21} />
    </span>
  );
}
export function Tile({ name }: { name: string }) {
  const [Icon, color] = groups[name] ?? groups.Friends;
  return (
    <span className={'tile ' + color}>
      <Icon size={21} />
    </span>
  );
}
export function Avatar({ name, index }: { name: string; index: number }) {
  const initial = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span className={'avatar color' + (index % 6)} title={name}>
      {initial}
    </span>
  );
}
export function Modal({
  title,
  close,
  busy,
  children,
}: {
  title: string;
  close: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(event)=>{event.preventDefault(); close();}}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet" inert={busy} aria-busy={busy}>
        <header className="sheet-top">
          <h2 id="modal-title">{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function GroupForm({
  group,
  locked,
  save,
  remove,
  reset,
}: {
  group?: Group;
  locked: Set<string>;
  save: (group: Group) => void;
  remove: () => void;
  reset?: () => void;
}) {
  const [icon, setIcon] = useState(group?.icon ?? 'Friends');
  const [members, setMembers] = useState(group?.members ?? [me]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  function include() {
    const names = name
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...members, ...names.map((n) => ({ id: newId(), name: n }))];
    if (new Set(next.map((m) => m.name.toLowerCase())).size !== next.length) {
      setError('Use a different name for each member.');
      return;
    }
    if (names.some((n) => n.length > 32)) {
      setError('Use up to 32 characters per member.');
      return;
    }
    setMembers(next);
    setName('');
    setError('');
    return next;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const title = String(data.get('title')).trim();
    if (!title) return setError('Enter a group name.');
    const all = include();
    if (all)
      save({
        id: group?.id ?? newId(),
        name: title,
        icon,
        members: all,
        currency: group?.currency ?? String(data.get('currency')),
      });
  }
  return (
    <form onSubmit={submit}>
      <div className="fields">
        <label>
          Group name
          <input
            required
            name="title"
            defaultValue={group?.name}
            maxLength={48}
            placeholder="e.g. Road trip"
          />
        </label>
        {!group && (
          <label>
            Currency
            <select name="currency">
              {Object.keys(currencies).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <fieldset>
        <legend>Group icon</legend>
        <div className="pick-icons">
          {Object.keys(groups).map((i) => (
            <button
              aria-label={i}
              title={i}
              key={i}
              aria-pressed={icon === i}
              type="button"
              onClick={() => setIcon(i)}
            >
              <Tile name={i} />
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="member">Members</label>
        <div className="fields member-field">
          <input
            id="member"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                include();
              }
            }}
            placeholder="e.g. Arjun, Priya, Rohan"
          />
          <button type="button" className="btn" onClick={include} aria-label="Add member">
            <Plus size={19} />
          </button>
        </div>
        <div className="chips">
          {members.map((m, i) => (
            <span key={m.id}>
              {m.name}
              {!!i && !locked.has(m.id) && (
                <button
                  type="button"
                  aria-label={'Remove ' + m.name}
                  onClick={() => setMembers(members.filter((x) => m.id !== x.id))}
                >
                  <X size={15} />
                </button>
              )}
            </span>
          ))}
        </div>
        {!!locked.size && (
          <p className="hint">
            Members in transactions stay in the group. New members are selected by default for
            future expenses.
          </p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="btn primary">{group ? 'Save changes' : 'Create group'}</button>
      {group && (
        <div className="danger-row">
          {reset && (
            <button type="button" onClick={reset}>
              Clear transactions
            </button>
          )}
          <button type="button" onClick={remove}>
            <Trash2 size={15} />
            Delete group
          </button>
        </div>
      )}
    </form>
  );
}

export function ExpenseForm({
  group,
  expense,
  save,
  remove,
}: {
  group: Group;
  expense?: Expense;
  save: (expense: Expense) => void;
  remove: () => void;
}) {
  const [value, setValue] = useState(expense ? String(expense.amount / 100) : '');
  const [error, setError] = useState('');
  const allIds = group.members.map((m) => m.id);
  const [selected, setSelected] = useState(() => new Set(expense?.participants ?? allIds));
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Always save in group order so reselecting someone never changes rounding.
  const ids = allIds.filter((id) => selected.has(id));
  const everyone = ids.length === allIds.length;
  const amount = parseAmount(value);
  function collapse() {
    setExpanded(false);
    trigger.current?.focus();
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ids.length) return;
    const data = new FormData(e.currentTarget);
    const description = String(data.get('description')).trim();
    if (!description) return setError('Enter an expense description.');
    if (!amount)
      return setError('Enter a positive amount with up to 9 digits and 2 decimal places.');
    save({
      id: expense?.id ?? newId(),
      description,
      amount,
      payer: String(data.get('payer')),
      participants: ids,
      date: String(data.get('date')),
    });
  }
  return (
    <form onSubmit={submit}>
      <label>
        Description
        <input
          name="description"
          required
          maxLength={90}
          defaultValue={expense?.description}
          placeholder="What was it for?"
        />
      </label>
      <label>
        Amount ({group.currency})
        <input
          inputMode="decimal"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="0.00"
        />
      </label>
      <div className="fields">
        <label>
          Paid by
          <select name="payer" defaultValue={expense?.payer}>
            {group.members.map((m) => (
              <option value={m.id} key={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input
            type="date"
            name="date"
            required
            defaultValue={expense?.date ?? day()}
            max={day()}
          />
        </label>
      </div>
      <div
        className="split-picker"
        onKeyDown={(e) => {
          if (expanded && e.key === 'Escape') {
            e.preventDefault();
            collapse();
          }
        }}
      >
        <label id="split-label" htmlFor="split-toggle">
          Split with
        </label>
        <button
          id="split-toggle"
          type="button"
          ref={trigger}
          className="split-info"
          aria-expanded={expanded}
          aria-controls="split-options"
          aria-labelledby="split-label split-value"
          onClick={() => setExpanded(!expanded)}
        >
          <Users size={18} />
          <span id="split-value">
            {everyone ? `Everyone (${ids.length})` : `${ids.length} of ${allIds.length} members`}
          </span>
          <b aria-live="polite">
            {amount > 0 && ids.length > 0 && (
              <>
                {amount % ids.length ? '≈ ' : ''}
                {money(Math.round(amount / ids.length), group.currency)} each
              </>
            )}
          </b>
          <ChevronDown size={17} />
        </button>
        <div id="split-options" hidden={!expanded}>
          <div className="split-actions">
            <button
              className="text-btn"
              type="button"
              onClick={() => setSelected(new Set(everyone ? [] : allIds))}
            >
              {everyone ? 'Clear all' : 'Select all'}
            </button>
            <button className="text-btn" type="button" onClick={collapse}>
              Done
            </button>
          </div>
          <div className="split-members" role="group" aria-label="Members sharing this expense">
            {group.members.map((member, i) => (
              <label key={member.id}>
                <span aria-hidden="true">
                  <Avatar name={member.name} index={i} />
                </span>
                {member.name}
                <input
                  type="checkbox"
                  checked={selected.has(member.id)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(member.id);
                    else next.delete(member.id);
                    setSelected(next);
                  }}
                />
              </label>
            ))}
          </div>
        </div>
        {!ids.length && (
          <p className="hint" role="alert">
            Select at least one member.
          </p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" disabled={!ids.length}>
        {expense ? 'Save changes' : 'Add expense'}
      </button>
      {expense && (
        <button className="danger" type="button" onClick={remove}>
          <Trash2 size={16} /> Delete expense
        </button>
      )}
    </form>
  );
}

export function Person({ member, members }: { member: Member; members: Member[] }) {
  return (
    <span className="person">
      <Avatar name={member.name} index={members.findIndex((m) => m.id === member.id)} />
      {member.name}
    </span>
  );
}

export function Confirmation({
  text,
  action,
  confirm,
  close,
}: {
  text: string;
  action: string;
  confirm: () => void;
  close: () => void;
}) {
  return (
    <div className="stack">
      <p>{text}</p>
      <div className="fields">
        <button className="btn" onClick={close}>
          Cancel
        </button>
        <button className="btn destructive" onClick={confirm}>
          <Check size={18} />
          {action}
        </button>
      </div>
    </div>
  );
}
