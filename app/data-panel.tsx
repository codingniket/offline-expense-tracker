import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Download, FileSpreadsheet, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { exportBackup, exportCSV, readBackup } from '../lib/backup';
import { day, empty, type Tracker } from '../lib/store';

function download(contents: string, format: 'json' | 'csv') {
  const type = format === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download =
    'splitly-' + (format === 'json' ? 'backup' : 'transactions') + '-' + day() + '.' + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function Summary({ data }: { data: Tracker }) {
  const ledgers = Object.values(data.ledgers);
  const counts = [
    ['Groups', data.groups.length],
    ['Expenses', ledgers.reduce((n, l) => n + l.expenses.length, 0)],
    ['Payments', ledgers.reduce((n, l) => n + l.payments.length, 0)],
  ];
  return (
    <div className="data-counts">
      {counts.map(([name, n]) => (
        <div key={name}>
          <b>{n}</b>
          <small>{name}</small>
        </div>
      ))}
    </div>
  );
}

function StorageStatus() {
  const [persistent, setPersistent] = useState<boolean>();
  const [notice, setNotice] = useState('');
  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then(setPersistent)
      .catch(() => {});
  }, []);
  if (persistent === undefined) return null;
  async function request() {
    const result = await navigator.storage.persist().catch(() => false);
    setPersistent(result);
    if (!result)
      setNotice('Your browser didn’t grant protection. Keep a backup outside the browser.');
  }
  return (
    <div className="storage-status">
      <ShieldCheck size={18} />
      <div>
        {persistent
          ? 'Persistent storage granted. Keep a separate backup.'
          : notice || 'Your browser may clear data when storage is low.'}
        {!persistent && !notice && typeof navigator.storage.persist === 'function' && (
          <button type="button" className="text-btn" onClick={request}>
            Request persistent storage
          </button>
        )}
      </div>
    </div>
  );
}

export default function DataPanel({
  data,
  replace,
}: {
  data: Tracker;
  replace: (next: Tracker, message: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof readBackup> | 'reset'>();
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const backup = () => download(exportBackup(data), 'json');

  async function preview(file: File) {
    setError('');
    setReading(true);
    try {
      const parsed = readBackup(await file.text());
      setPending(parsed);
    } catch {
      setError('Could not read this file as a valid Splitly JSON backup. Your data is unchanged.');
    } finally {
      setReading(false);
    }
  }
  if (pending) {
    const reset = pending === 'reset';
    return (
      <div className="stack data-confirm">
        <h3>{reset ? 'Reset all Splitly data?' : 'Restore this backup?'}</h3>
        {!reset && <p>Backup from {new Date(pending.exportedAt).toLocaleString()}</p>}
        <Summary data={reset ? data : pending.data} />
        <p>
          {reset
            ? 'This permanently deletes your profile, groups, expenses and payments from this browser.'
            : 'This replaces your profile and all groups, expenses and payments in this browser with the backup.'}{' '}
          Other devices are unaffected.
        </p>
        <button className="text-btn" onClick={backup}>
          <Download size={16} />
          Export current backup first
        </button>
        {reset && (
          <label>
            Type RESET to confirm
            <input
              value={confirmation}
              autoComplete="off"
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </label>
        )}
        <div className="fields">
          <button
            className="btn"
            onClick={() => {
              setPending(undefined);
              setConfirmation('');
            }}
          >
            Cancel
          </button>
          <button
            className={'btn ' + (reset ? 'destructive' : 'primary')}
            disabled={reset && confirmation !== 'RESET'}
            onClick={() =>
              replace(
                reset ? empty : pending.data,
                reset ? 'Splitly data reset in this browser.' : 'Backup restored in this browser.',
              )
            }
          >
            {reset ? 'Reset data' : 'Restore backup'}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="data-panel">
      <p className="muted">
        Saved in this browser only. Keep exported files somewhere private. They contain unencrypted
        records.
      </p>
      <Summary data={data} />
      <input
        ref={fileInput}
        aria-label="Choose JSON backup"
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void preview(file);
        }}
      />
      <div className="data-options" inert={reading}>
        <button onClick={backup}>
          <span className="tile purple">
            <Download size={19} />
          </span>
          <span>
            Export backup<small>Save all data as a JSON file</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => fileInput.current?.click()}>
          <span className="tile blue">
            <Upload size={19} />
          </span>
          <span>
            Import backup<small>Preview and restore a JSON file</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => download(exportCSV(data), 'csv')}>
          <span className="tile green">
            <FileSpreadsheet size={19} />
          </span>
          <span>
            Export CSV<small>Expenses and payments in all groups</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button
          onClick={() => {
            setError('');
            setPending('reset');
          }}
        >
          <span className="tile pink">
            <Trash2 size={19} />
          </span>
          <span>
            Reset data<small>Erase Splitly records in this browser</small>
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
      {reading && <p role="status">Checking backup…</p>}
      {error && <p role="alert">{error}</p>}
      <StorageStatus />
    </div>
  );
}
