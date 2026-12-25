'use client';

import Link from 'next/link';
import {useMemo, useState} from 'react';

import controls from '@/components/controls.module.css';
import {Dialog} from '@/components/Dialog';
import {Icon} from '@/components/icons/Icon';
import list from '@/components/list.module.css';
import {PageHeader} from '@/components/PageHeader';
import {
  formatInterval,
  formatLongDate,
  formatMonth,
  formatNumericDate,
  formatTime,
} from '@/lib/dates';
import {errorMessage} from '@/lib/errors';
import {leaveWaitlist, useMyWaitlist, waitlistStatus} from '@/lib/waitlist';
import type {WaitlistDetails, WaitlistStatus} from '@/lib/waitlist';

type Filter = 'all' | 'active' | 'notified';

const filters: {key: Filter; label: string}[] = [
  {key: 'all', label: 'Toate'},
  {key: 'active', label: 'Active'},
  {key: 'notified', label: 'Notificate'},
];

const statusInfo: Record<WaitlistStatus, {label: string; tone: 'pending' | 'approved' | 'muted'}> = {
  active: {label: 'În așteptare', tone: 'pending'},
  notified: {label: 'Loc eliberat', tone: 'approved'},
  expired: {label: 'Expirată', tone: 'muted'},
};

/** Figma "Utilizator / Listă de așteptare": the user's waitlist entries and cancellation. */
export function MyWaitlist() {
  const entries = useMyWaitlist();
  const [now] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const visible = useMemo(() => {
    const text = query.trim().toLocaleLowerCase('ro');
    return (entries ?? []).filter((entry) => {
      const status = waitlistStatus(entry, now);
      if (filter === 'active' && status !== 'active') {
        return false;
      }
      if (filter === 'notified' && status !== 'notified') {
        return false;
      }
      if (text === '') {
        return true;
      }
      const haystack = [
        entry.resourceName,
        entry.resourceLocation ?? '',
        formatNumericDate(new Date(entry.startAt)),
      ]
        .join(' ')
        .toLocaleLowerCase('ro');
      return haystack.includes(text);
    });
  }, [entries, query, filter, now]);

  const toCancel = entries?.find((entry) => entry.id === cancelId) ?? null;
  const count = entries?.length ?? 0;

  return (
    <>
      <PageHeader
        title="Lista de așteptare"
        subtitle="Sloturile ocupate pentru care primești un e-mail când se eliberează."
        aside={entries && `${count} ${count === 1 ? 'înscriere' : 'înscrieri'}`}
      />

      <div className={list.toolbar}>
        <label className={list.search}>
          <Icon name="search" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Caută după resursă sau dată (ZZ.LL.AAAA)…"
            aria-label="Caută"
          />
        </label>
        <div className={list.filters} role="group" aria-label="Status">
          {filters.map(({key, label}) => (
            <button
              key={key}
              type="button"
              className={filter === key ? `${list.filter} ${list.filterActive}` : list.filter}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <p className={list.feedback} role="status">
          <Icon name="check" />
          {feedback}
        </p>
      )}

      {entries === undefined ? null : visible.length === 0 ? (
        <p className={`${list.list} ${list.empty}`}>
          {count === 0
            ? 'Nu ești înscris pe nicio listă de așteptare. Deschide o sală sau un echipament și alege un slot ocupat.'
            : 'Nicio înscriere nu corespunde căutării.'}
        </p>
      ) : (
        <ul className={list.list}>
          {visible.map((entry) => {
            const start = new Date(entry.startAt);
            const status = waitlistStatus(entry, now);
            const badge = statusInfo[status];
            const notifiedAt = entry.notifiedAt ? new Date(entry.notifiedAt) : null;
            const details = [
              formatInterval(entry.startAt, entry.endAt),
              entry.resourceLocation,
              notifiedAt
                ? `notificat ${formatNumericDate(notifiedAt)}, ${formatTime(notifiedAt)}`
                : null,
            ].filter(Boolean);

            return (
              <li key={entry.id} className={list.row}>
                <div className={list.date}>
                  <span className={list.day}>{start.getDate()}</span>
                  <span className={list.month}>{formatMonth(start)}</span>
                </div>
                <div className={list.text}>
                  <p className={list.name}>{entry.resourceName}</p>
                  <p className={list.subtitle}>{details.join(' · ')}</p>
                </div>
                <p className={`${list.status} ${list[badge.tone]}`}>{badge.label}</p>
                <div className={list.actions}>
                  {status === 'notified' && entry.resourceFound && start > now && (
                    <Link href={`/resurse/${entry.resourceId}`} className={controls.primary}>
                      Vezi calendarul
                    </Link>
                  )}
                  <button
                    type="button"
                    className={controls.danger}
                    onClick={() => setCancelId(entry.id)}
                  >
                    Anulează
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {toCancel && (
        <CancelWaitlistDialog
          entry={toCancel}
          onClose={() => setCancelId(null)}
          onCancelled={() => {
            setCancelId(null);
            setFeedback(`Înscrierea pentru ${toCancel.resourceName} a fost anulată.`);
          }}
        />
      )}
    </>
  );
}

interface CancelWaitlistDialogProps {
  entry: WaitlistDetails;
  onClose: () => void;
  onCancelled: () => void;
}

function CancelWaitlistDialog({entry, onClose, onCancelled}: CancelWaitlistDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await leaveWaitlist(entry.id);
      onCancelled();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Anulezi înscrierea?"
      icon="alert"
      tone="danger"
      description={`${entry.resourceName}, ${formatLongDate(new Date(entry.startAt)).toLocaleLowerCase('ro')}, ${formatInterval(entry.startAt, entry.endAt)}. Nu vei mai primi e-mail dacă intervalul se eliberează.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={controls.secondary} onClick={onClose}>
            Renunță
          </button>
          <button
            type="button"
            className={controls.dangerSolid}
            disabled={busy}
            onClick={() => void confirm()}
          >
            Anulează înscrierea
          </button>
        </>
      }
    >
      {error && (
        <p className={controls.error} role="alert">
          <Icon name="alert" />
          {error}
        </p>
      )}
    </Dialog>
  );
}
