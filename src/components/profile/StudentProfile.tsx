'use client';

import {useMemo, useState} from 'react';
import {useRouter} from 'next/navigation';

import styles from '@/components/admin/AdminProfile.module.css';
import controls from '@/components/controls.module.css';
import {Icon} from '@/components/icons/Icon';
import {PageHeader} from '@/components/PageHeader';
import {signOut} from '@/lib/auth';
import {defaultNotificationPreferences, fetchMe} from '@/lib/backend';
import {ApiError} from '@/lib/errors';
import {signOutItem} from '@/lib/navigation';
import {updateMyPreferences} from '@/lib/profile';
import {useMyReservations} from '@/lib/reservations';
import {useSession} from '@/lib/session';
import {useQuery} from '@/lib/store';
import type {NotificationPreferences} from '@/lib/types';
import {useMyWaitlist} from '@/lib/waitlist';

const preferenceItems: Array<{
  key: keyof NotificationPreferences;
  label: string;
  description?: string;
}> = [
  {
    key: 'notifyDecision',
    label: 'Cerere aprobată sau respinsă',
    description: 'Inclusiv motivul respingerii',
  },
  {
    key: 'notifyTraining',
    label: 'Instruire necesară',
    description: 'Data și locul instruirii',
  },
  {
    key: 'notifyWaitlist',
    label: 'Slot eliberat din lista de așteptare',
  },
  {
    key: 'notifyReminder',
    label: 'Memento cu o zi înainte de rezervare',
  },
  {
    key: 'notifyMaintenance',
    label: 'Rezervare afectată de mentenanță',
    description: 'Reprogramare sau anulare',
  },
];

function samePreferences(a: NotificationPreferences, b: NotificationPreferences): boolean {
  return (
    a.notifyDecision === b.notifyDecision &&
    a.notifyTraining === b.notifyTraining &&
    a.notifyWaitlist === b.notifyWaitlist &&
    a.notifyReminder === b.notifyReminder &&
    a.notifyMaintenance === b.notifyMaintenance
  );
}

function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim()[0] ?? '';
  const last = lastName.trim()[0] ?? '';
  return `${first}${last}`.toUpperCase() || 'S';
}

function formatMemberSince(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleDateString('ro-RO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatHours(hours: number): string {
  return hours.toLocaleString('ro-RO', {maximumFractionDigits: 1});
}

/** Figma "Utilizator / 15 · Profil" (E1-65): stats, account details and backend email preferences. */
export function StudentProfile() {
  const router = useRouter();
  const session = useSession();
  const me = useQuery('me', fetchMe);
  const reservations = useMyReservations();
  const waitlistEntries = useMyWaitlist();
  const [now] = useState(() => new Date());

  const [draft, setDraft] = useState<NotificationPreferences | null>(null);
  const [savedOverride, setSavedOverride] = useState<{
    base: NotificationPreferences | undefined;
    value: NotificationPreferences;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: 'saved' | 'error';
    message: string;
  } | null>(null);

  // Ignore any cached `me` belonging to a previous account while the new fetch is in flight.
  const currentMe = me && session?.user && me.id === session.user.id ? me : undefined;
  const isLoaded = currentMe !== undefined;

  const serverPrefs = currentMe?.notificationPreferences;
  const savedPrefs =
    savedOverride && savedOverride.base === serverPrefs
      ? savedOverride.value
      : (serverPrefs ?? defaultNotificationPreferences);
  const prefs = draft ?? savedPrefs;
  const hasChanges = draft !== null && !samePreferences(draft, savedPrefs);

  const monthLabel = useMemo(() => now.toLocaleDateString('ro-RO', {month: 'long'}), [now]);

  const stats = useMemo(() => {
    const monthStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const monthEndMs = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
    const nowMs = now.getTime();

    const active = reservations
      ? reservations.filter(
          (r) => r.status === 'APPROVED' && new Date(r.endAt).getTime() > nowMs,
        ).length
      : null;

    const pending = reservations
      ? reservations.filter(
          (r) => r.status === 'PENDING' || r.status === 'AWAITING_TRAINING',
        ).length
      : null;

    const hoursThisMonth = reservations
      ? reservations.reduce((sum, r) => {
          if (r.status !== 'APPROVED' && r.status !== 'COMPLETED') {
            return sum;
          }
          const startMs = Math.max(new Date(r.startAt).getTime(), monthStartMs);
          const endMs = Math.min(new Date(r.endAt).getTime(), monthEndMs);
          return endMs > startMs ? sum + (endMs - startMs) / 3_600_000 : sum;
        }, 0)
      : null;

    const waitlist = waitlistEntries
      ? waitlistEntries.filter((entry) => new Date(entry.endAt).getTime() > nowMs).length
      : null;

    return {active, pending, hoursThisMonth, waitlist};
  }, [reservations, waitlistEntries, now]);

  function togglePreference(key: keyof NotificationPreferences) {
    if (!isLoaded || saving) {
      return;
    }
    setSaveFeedback(null);
    setDraft({...prefs, [key]: !prefs[key]});
  }

  async function savePreferences() {
    if (!isLoaded || !hasChanges || saving) {
      return;
    }
    setSaving(true);
    setSaveFeedback(null);
    try {
      const updated = await updateMyPreferences(prefs);
      setSavedOverride({
        base: serverPrefs,
        value: updated.notificationPreferences ?? prefs,
      });
      setDraft(null);
      setSaveFeedback({
        kind: 'saved',
        message: 'Preferințele de notificare au fost salvate.',
      });
    } catch (error) {
      setSaveFeedback({
        kind: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'Preferințele nu au putut fi salvate pe server.',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSignOut() {
    signOut();
    router.replace(signOutItem.href);
  }

  const displayUser = currentMe ?? session?.user ?? null;
  const fullName = displayUser ? `${displayUser.firstName} ${displayUser.lastName}` : '—';
  const initials = displayUser ? getInitials(displayUser.firstName, displayUser.lastName) : 'S';
  const roleLabel = displayUser?.role === 'ADMIN' ? 'Administrator' : 'Student';
  const teamName = currentMe === undefined ? 'Se încarcă…' : (currentMe.team?.name ?? 'Nicio echipă');
  const memberSince =
    currentMe === undefined ? 'Se încarcă…' : formatMemberSince(currentMe.createdAt);

  return (
    <>
      <PageHeader
        title="Profil"
        subtitle="Datele contului instituțional și preferințele de notificare."
      />

      <section className={styles.stats} aria-label="Sumar student">
        <Stat
          label="Rezervări active"
          value={stats.active !== null ? String(stats.active) : '–'}
          hint="Rezervări aprobate care nu s-au încheiat încă."
        />
        <Stat
          label="În așteptare"
          value={stats.pending !== null ? String(stats.pending) : '–'}
          tone="amber"
          hint="Cereri în așteptare sau care necesită instruire."
        />
        <Stat
          label={`Ore rezervate în ${monthLabel}`}
          value={stats.hoursThisMonth !== null ? formatHours(stats.hoursThisMonth) : '–'}
          hint="Totalul orelor aprobate sau finalizate în luna curentă."
        />
        <Stat
          label="Pe lista de așteptare"
          value={stats.waitlist !== null ? String(stats.waitlist) : '–'}
          hint="Înscrieri viitoare active sau notificate pe lista de așteptare."
        />
      </section>

      <section className={styles.grid} aria-label="Detalii cont și preferințe">
        <article className={`${styles.card} ${styles.account}`}>
          <div className={styles.identity}>
            <div className={styles.avatar} aria-hidden="true">
              {initials}
            </div>
            <h2 className={styles.name}>{fullName}</h2>
            <p className={styles.email}>{displayUser?.email ?? '—'}</p>
            <span className={styles.roleBadge}>
              <span className={styles.roleDot} aria-hidden="true" />
              {roleLabel}
            </span>
          </div>

          <dl className={styles.details}>
            <div className={styles.detailItem}>
              <dt>Echipă</dt>
              <dd>{teamName}</dd>
            </div>
            <div className={styles.detailItem}>
              <dt>Autentificare</dt>
              <dd>Google instituțional</dd>
            </div>
            <div className={styles.detailItem}>
              <dt>Membru din</dt>
              <dd>{memberSince}</dd>
            </div>
          </dl>
        </article>

        <article className={`${styles.card} ${styles.notifications}`}>
          <header className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Notificări prin email</h2>
            <p className={styles.cardSubtitle}>Alege ce emailuri primești de la RRM.</p>
          </header>

          <ul className={styles.prefList} aria-busy={!isLoaded}>
            {preferenceItems.map((item) => {
              const checked = prefs[item.key];
              return (
                <li key={item.key} className={styles.prefRow}>
                  <div className={styles.prefText}>
                    <span className={styles.prefLabel}>{item.label}</span>
                    {item.description && (
                      <span className={styles.prefDescription}>{item.description}</span>
                    )}
                  </div>
                  {isLoaded ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={item.label}
                      disabled={saving}
                      className={checked ? `${styles.switch} ${styles.switchOn}` : styles.switch}
                      onClick={() => togglePreference(item.key)}
                    >
                      <span className={styles.thumb} aria-hidden="true" />
                    </button>
                  ) : (
                    <span
                      className={styles.switch}
                      style={{opacity: 0.45, cursor: 'default'}}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ul>

          {saveFeedback?.kind === 'saved' && (
            <p className={controls.notice} role="status">
              {saveFeedback.message}
            </p>
          )}
          {saveFeedback?.kind === 'error' && (
            <p className={controls.warning} role="alert">
              <Icon name="alert" />
              {saveFeedback.message}
            </p>
          )}

          <div className={styles.footer}>
            <span className={styles.footerNote}>Preferințele sunt salvate în contul tău.</span>
            <div className={styles.actions}>
              <button type="button" className={controls.secondary} onClick={handleSignOut}>
                Deconectare
              </button>
              <button
                type="button"
                className={controls.primary}
                onClick={savePreferences}
                disabled={!isLoaded || !hasChanges || saving}
              >
                {saving ? 'Se salvează…' : 'Salvează preferințele'}
              </button>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}

interface StatProps {
  label: string;
  value: string;
  tone?: 'default' | 'amber';
  hint?: string;
}

function Stat({label, value, tone = 'default', hint}: StatProps) {
  const valueClass =
    tone === 'amber' ? `${styles.statValue} ${styles.amber}` : styles.statValue;

  return (
    <div className={styles.stat} title={hint}>
      <span className={styles.statLabel}>{label}</span>
      <span className={valueClass}>{value}</span>
    </div>
  );
}
