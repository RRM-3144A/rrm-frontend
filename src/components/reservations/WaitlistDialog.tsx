'use client';

import Link from 'next/link';
import {useMemo, useState} from 'react';

import controls from '@/components/controls.module.css';
import {Dialog} from '@/components/Dialog';
import {Icon} from '@/components/icons/Icon';
import {formatLongDate, formatTime, slotMinutes} from '@/lib/dates';
import {errorMessage} from '@/lib/errors';
import {formatSlots, resourceSubtitle} from '@/lib/format';
import type {Resource} from '@/lib/types';
import {joinWaitlist, useMyWaitlist} from '@/lib/waitlist';

interface WaitlistDialogProps {
  resource: Resource;
  start: Date;
  end: Date;
  onClose: () => void;
}

/** Popup opened when the user chooses a full slot and clicks "Înscrie-mă pe lista de așteptare". */
export function WaitlistDialog({resource, start, end, onClose}: WaitlistDialogProps) {
  const entries = useMyWaitlist();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const slotCount = (end.getTime() - start.getTime()) / (slotMinutes * 60_000);
  const interval = `${formatTime(start)} – ${formatTime(end)}`;

  const alreadyJoined = useMemo(
    () =>
      (entries ?? []).some(
        (entry) =>
          entry.resourceId === resource.id &&
          entry.notifiedAt === null &&
          new Date(entry.startAt).getTime() === start.getTime() &&
          new Date(entry.endAt).getTime() === end.getTime(),
      ),
    [entries, resource.id, start, end],
  );

  async function submit() {
    if (alreadyJoined) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await joinWaitlist({
        resourceId: resource.id,
        startAt: start.toISOString(),
        endAt: end.toISOString(),
      });
      setSent(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <Dialog
        title="Înscris pe lista de așteptare"
        icon="check"
        tone="success"
        description={
          <>
            Te-ai înscris pentru <strong>{resource.name}</strong>,{' '}
            {formatLongDate(start).toLocaleLowerCase('ro')}, {interval}. Primești un e-mail automat
            dacă intervalul se eliberează.
          </>
        }
        onClose={onClose}
        footer={
          <>
            <button type="button" className={controls.secondary} onClick={onClose}>
              Închide
            </button>
            <Link href="/lista-asteptare" className={controls.primary}>
              Vezi lista de așteptare
            </Link>
          </>
        }
      />
    );
  }

  return (
    <Dialog
      title="Înscriere pe lista de așteptare"
      icon="clock"
      description={`${resource.name} · ${resourceSubtitle(resource)}. Intervalul ales este ocupat complet.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={controls.secondary} onClick={onClose}>
            Renunță
          </button>
          {alreadyJoined ? (
            <Link href="/lista-asteptare" className={controls.primary}>
              Vezi lista de așteptare
            </Link>
          ) : (
            <button
              type="button"
              className={controls.primary}
              disabled={submitting}
              onClick={() => void submit()}
            >
              {submitting ? 'Se înscrie…' : 'Înscrie-mă pe lista de așteptare'}
            </button>
          )}
        </>
      }
    >
      <dl className={controls.details}>
        <div>
          <dt>Data</dt>
          <dd>{formatLongDate(start)}</dd>
        </div>
        <div>
          <dt>Interval</dt>
          <dd>
            {interval} · {formatSlots(slotCount)}
          </dd>
        </div>
      </dl>

      {alreadyJoined ? (
        <p className={controls.notice}>
          <Icon name="info" />
          Ești deja înscris pe lista de așteptare pentru acest interval. Poți urmări sau anula
          înscrierea din pagina Lista de așteptare.
        </p>
      ) : (
        <p className={controls.notice}>
          <Icon name="mail" />
          Dacă o rezervare existentă se anulează și intervalul devine disponibil, primești un e-mail
          ca să îl poți rezerva.
        </p>
      )}
      {error && (
        <p className={controls.error} role="alert">
          <Icon name="alert" />
          {error}
        </p>
      )}
    </Dialog>
  );
}
