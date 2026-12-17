'use client';

import {useCallback, useMemo, useState, useSyncExternalStore} from 'react';
import {useRouter} from 'next/navigation';

import controls from '@/components/controls.module.css';
import {Icon} from '@/components/icons/Icon';
import {PageHeader} from '@/components/PageHeader';
import {signOut} from '@/lib/auth';
import {fetchMe} from '@/lib/backend';
import {signOutItem} from '@/lib/navigation';
import {useReceivedRequests} from '@/lib/requests';
import {useManagedResources} from '@/lib/resources';
import {useSession} from '@/lib/session';
import {useQuery} from '@/lib/store';
import {currentMonth, fromDateInput, useTeamUsage} from '@/lib/usage';

import styles from './AdminProfile.module.css';

interface NotificationPreferences {
  newRequest: boolean;
  cancelledByApplicant: boolean;
  maintenanceOverlap: boolean;
  dailySummary: boolean;
}

const defaultPreferences: NotificationPreferences = {
  newRequest: true,
  cancelledByApplicant: true,
  maintenanceOverlap: true,
  dailySummary: false,
};

const preferenceItems: Array<{
  key: keyof NotificationPreferences;
  label: string;
  description?: string;
}> = [
  {
    key: 'newRequest',
    label: 'Cerere nouă de rezervare',
    description: 'Pentru resursele administrate de tine',
  },
  {
    key: 'cancelledByApplicant',
    label: 'Cerere anulată de solicitant',
  },
  {
    key: 'maintenanceOverlap',
    label: 'Rezervări afectate de mentenanță',
  },
  {
    key: 'dailySummary',
    label: 'Rezumat zilnic al cererilor',
    description: 'Trimis la 08:00',
  },
];

const prefListeners = new Set<() => void>();

function subscribePreferences(listener: () => void): () => void {
  prefListeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    prefListeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function parsePreferences(raw: string | null | undefined): NotificationPreferences {
  if (!raw) {
    return defaultPreferences;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      newRequest:
        typeof parsed.newRequest === 'boolean' ? parsed.newRequest : defaultPreferences.newRequest,
      cancelledByApplicant:
        typeof parsed.cancelledByApplicant === 'boolean'
          ? parsed.cancelledByApplicant
          : defaultPreferences.cancelledByApplicant,
      maintenanceOverlap:
        typeof parsed.maintenanceOverlap === 'boolean'
          ? parsed.maintenanceOverlap
          : defaultPreferences.maintenanceOverlap,
      dailySummary:
        typeof parsed.dailySummary === 'boolean'
          ? parsed.dailySummary
          : defaultPreferences.dailySummary,
    };
  } catch {
    return defaultPreferences;
  }
}

function samePreferences(a: NotificationPreferences, b: NotificationPreferences): boolean {
  return (
    a.newRequest === b.newRequest &&
    a.cancelledByApplicant === b.cancelledByApplicant &&
    a.maintenanceOverlap === b.maintenanceOverlap &&
    a.dailySummary === b.dailySummary
  );
}

function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim()[0] ?? '';
  const last = lastName.trim()[0] ?? '';
  return `${first}${last}`.toUpperCase() || 'A';
}

/** Figma "Admin / Profil administrator" (E1-71): stats, account details and email preferences. */
export function AdminProfile() {
  const router = useRouter();
  const session = useSession();
  const me = useQuery('me', fetchMe);
  const resources = useManagedResources();
  const requests = useReceivedRequests();
  const [month] = useState(() => ({...currentMonth(), resourceId: null as number | null}));
  const usageRows = useTeamUsage(month);

  const user = session?.user ?? null;
  // Backend UserOut does not expose notification prefs yet (task 10.3); persist locally per user.
  const storageKey = user ? `rrm.admin.notifications.${user.id}` : null;

  const readStored = useCallback((): string | null => {
    if (!storageKey) {
      return null;
    }
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  }, [storageKey]);

  const rawSaved = useSyncExternalStore<string | null | undefined>(
    subscribePreferences,
    readStored,
    () => undefined,
  );
  const savedPrefs = useMemo(() => parsePreferences(rawSaved), [rawSaved]);

  const [draftState, setDraftState] = useState<{
    key: string;
    prefs: NotificationPreferences;
  } | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<'saved' | 'error' | null>(null);

  const activeDraft = draftState && draftState.key === storageKey ? draftState.prefs : null;
  const prefs = activeDraft ?? savedPrefs;
  const hasChanges = activeDraft !== null && !samePreferences(activeDraft, savedPrefs);

  const stats = useMemo(() => {
    const waiting = requests ? requests.filter((r) => !r.needsReview).length : null;
    const needsReview = requests ? requests.filter((r) => r.needsReview).length : null;
    const approvedThisMonth = usageRows
      ? usageRows.reduce((sum, row) => sum + row.reservationsCount, 0)
      : null;
    return {
      managedCount: resources ? resources.length : null,
      waiting,
      needsReview,
      approvedThisMonth,
    };
  }, [resources, requests, usageRows]);

  const monthLabel = useMemo(
    () => fromDateInput(month.startDate).toLocaleDateString('ro-RO', {month: 'long'}),
    [month.startDate],
  );

  const managedResourceNames = useMemo(() => {
    if (resources === undefined) {
      return 'Se încarcă…';
    }
    if (resources.length === 0) {
      return 'Nicio resursă administrată';
    }
    return resources.map((r) => r.name).join(', ');
  }, [resources]);

  function togglePreference(key: keyof NotificationPreferences) {
    if (!storageKey) {
      return;
    }
    setSaveFeedback(null);
    setDraftState({
      key: storageKey,
      prefs: {...prefs, [key]: !prefs[key]},
    });
  }

  function savePreferences() {
    if (!storageKey) {
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(prefs));
      setDraftState(null);
      setSaveFeedback('saved');
      prefListeners.forEach((listener) => listener());
    } catch {
      setSaveFeedback('error');
    }
  }

  function handleSignOut() {
    signOut();
    router.replace(signOutItem.href);
  }

  const fullName = user ? `${user.firstName} ${user.lastName}` : '—';
  const initials = user ? getInitials(user.firstName, user.lastName) : 'A';
  const department = me === undefined ? 'Se încarcă…' : (me.team?.name ?? '—');

  return (
    <>
      <PageHeader
        title="Profil"
        subtitle="Contul de administrator și notificările primite."
      />

      <section className={styles.stats} aria-label="Sumar administrator">
        <Stat
          label="Resurse administrate"
          value={stats.managedCount !== null ? String(stats.managedCount) : '–'}
        />
        <Stat
          label="Cereri în așteptare"
          value={stats.waiting !== null ? String(stats.waiting) : '–'}
          tone="amber"
          hint="Cereri aflate în așteptare sau care necesită instruire."
        />
        <Stat
          label="De reanalizat"
          value={stats.needsReview !== null ? String(stats.needsReview) : '–'}
          tone="danger"
          hint="Rezervări aprobate afectate de un interval nou de mentenanță."
        />
        <Stat
          label={`Aprobate în ${monthLabel}`}
          value={stats.approvedThisMonth !== null ? String(stats.approvedThisMonth) : '–'}
          hint="Rezervări aprobate sau finalizate în luna curentă."
        />
      </section>

      <section className={styles.grid} aria-label="Detalii cont și preferințe">
        <article className={`${styles.card} ${styles.account}`}>
          <div className={styles.identity}>
            <div className={styles.avatar} aria-hidden="true">
              {initials}
            </div>
            <h2 className={styles.name}>{fullName}</h2>
            <p className={styles.email}>{user?.email ?? '—'}</p>
            <span className={styles.roleBadge}>
              <span className={styles.roleDot} aria-hidden="true" />
              Administrator
            </span>
          </div>

          <dl className={styles.details}>
            <div className={styles.detailItem}>
              <dt>Departament</dt>
              <dd>{department}</dd>
            </div>
            <div className={styles.detailItem}>
              <dt>Resurse</dt>
              <dd>{managedResourceNames}</dd>
            </div>
            <div className={styles.detailItem}>
              <dt>Autentificare</dt>
              <dd>Google instituțional</dd>
            </div>
          </dl>
        </article>

        <article className={`${styles.card} ${styles.notifications}`}>
          <header className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Notificări prin email</h2>
            <p className={styles.cardSubtitle}>
              Emailurile pe care le primești ca administrator.
            </p>
          </header>

          <ul className={styles.prefList}>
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
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.label}
                    disabled={!storageKey}
                    className={checked ? `${styles.switch} ${styles.switchOn}` : styles.switch}
                    onClick={() => togglePreference(item.key)}
                  >
                    <span className={styles.thumb} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>

          {saveFeedback === 'saved' && (
            <p className={controls.notice} role="status">
              Preferințele au fost salvate local în browser.
            </p>
          )}
          {saveFeedback === 'error' && (
            <p className={controls.warning} role="alert">
              <Icon name="alert" />
              Preferințele nu au putut fi salvate în browser.
            </p>
          )}

          <div className={styles.footer}>
            <span className={styles.footerNote}>
              Salvate local până la integrarea cu serverul.
            </span>
            <div className={styles.actions}>
              <button
                type="button"
                className={controls.secondary}
                onClick={handleSignOut}
              >
                Deconectare
              </button>
              <button
                type="button"
                className={controls.primary}
                onClick={savePreferences}
                disabled={!storageKey || !hasChanges}
              >
                Salvează preferințele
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
  tone?: 'default' | 'amber' | 'danger';
  hint?: string;
}

function Stat({label, value, tone = 'default', hint}: StatProps) {
  const valueClass =
    tone === 'amber'
      ? `${styles.statValue} ${styles.amber}`
      : tone === 'danger'
        ? `${styles.statValue} ${styles.danger}`
        : styles.statValue;

  return (
    <div className={styles.stat} title={hint}>
      <span className={styles.statLabel}>{label}</span>
      <span className={valueClass}>{value}</span>
    </div>
  );
}
