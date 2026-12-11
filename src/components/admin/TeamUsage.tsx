'use client';

import {useMemo, useState} from 'react';

import controls from '@/components/controls.module.css';
import {Icon} from '@/components/icons/Icon';
import {PageHeader} from '@/components/PageHeader';
import {errorMessage} from '@/lib/errors';
import {useManagedResources} from '@/lib/resources';
import {capacityHours, currentMonth, downloadUsageCsv, formatHours, useTeamUsage} from '@/lib/usage';
import type {UsageFilters} from '@/lib/usage';

import styles from './TeamUsage.module.css';

/** Figma "Admin / Utilizare pe echipe" (E1-66): filters, totals and one row per team. */
export function TeamUsage() {
  const resources = useManagedResources();
  const [draft, setDraft] = useState<UsageFilters>(() => ({...currentMonth(), resourceId: null}));
  const [applied, setApplied] = useState<UsageFilters>(draft);
  const rows = useTeamUsage(applied);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadUsageCsv(applied);
    } catch (caught) {
      setExportError(errorMessage(caught));
    } finally {
      setExporting(false);
    }
  }

  const invalidRange = draft.endDate < draft.startDate;
  const changed =
    draft.startDate !== applied.startDate ||
    draft.endDate !== applied.endDate ||
    draft.resourceId !== applied.resourceId;

  const totals = useMemo(() => {
    const list = rows ?? [];
    const hours = list.reduce((sum, row) => sum + row.reservedHours, 0);
    const inScope = (resources ?? []).filter(
      (r) => applied.resourceId === null || r.id === applied.resourceId,
    );
    const capacity = capacityHours(inScope, applied.startDate, applied.endDate);
    return {
      reservations: list.reduce((sum, row) => sum + row.reservationsCount, 0),
      hours,
      teams: list.filter((row) => row.teamId !== null).length,
      occupancy: capacity > 0 ? (hours / capacity) * 100 : null,
    };
  }, [rows, resources, applied]);

  return (
    <>
      <PageHeader
        title="Utilizare pe echipe"
        subtitle="Rezervări aprobate sau finalizate pe intervalul ales. Informația e orientativă; sistemul nu impune limite."
        aside={
          <button
            type="button"
            className={controls.secondary}
            onClick={() => void exportCsv()}
            disabled={exporting || !rows}
            title="Descarcă datele afișate, pentru Excel"
          >
            {exporting ? 'Se exportă…' : 'Exportă CSV'}
          </button>
        }
      />
      {exportError && (
        <p className={controls.error} role="alert">
          <Icon name="alert" />
          {exportError}
        </p>
      )}

      <form
        className={styles.filters}
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalidRange) {
            setApplied(draft);
          }
        }}
      >
        <label className={controls.field}>
          <span className={controls.label}>De la</span>
          <input
            type="date"
            className={controls.input}
            value={draft.startDate}
            max={draft.endDate}
            required
            onChange={(event) => setDraft({...draft, startDate: event.target.value})}
          />
        </label>
        <label className={controls.field}>
          <span className={controls.label}>Până la</span>
          <input
            type="date"
            className={controls.input}
            value={draft.endDate}
            min={draft.startDate}
            required
            onChange={(event) => setDraft({...draft, endDate: event.target.value})}
          />
        </label>
        <label className={controls.field}>
          <span className={controls.label}>Resursă</span>
          <select
            className={controls.select}
            value={draft.resourceId ?? 'all'}
            onChange={(event) =>
              setDraft({
                ...draft,
                resourceId: event.target.value === 'all' ? null : Number(event.target.value),
              })
            }
          >
            <option value="all">Toate resursele mele</option>
            {(resources ?? []).map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resource.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={controls.primary} disabled={invalidRange || !changed}>
          Aplică
        </button>
      </form>
      {invalidRange && (
        <p className={controls.error} role="alert">
          <Icon name="alert" />
          Data de sfârșit trebuie să fie după data de început.
        </p>
      )}

      <section className={styles.stats} aria-label="Totaluri">
        <Stat label="Rezervări" value={rows ? String(totals.reservations) : '–'} />
        <Stat label="Ore rezervate" value={rows ? formatHours(totals.hours) : '–'} />
        <Stat label="Echipe active" value={rows ? String(totals.teams) : '–'} />
        <Stat
          label="Grad de ocupare"
          value={rows && totals.occupancy !== null ? formatPercent(totals.occupancy) : '–'}
          accent
          hint="Ore rezervate raportate la orele de funcționare × echipele permise simultan (fără a scădea mentenanța)."
        />
      </section>

      <section className={styles.table} aria-label="Utilizare pe echipe">
        <div className={`${styles.row} ${styles.head}`} role="row">
          <span>Echipă</span>
          <span>Rezervări</span>
          <span>Ore</span>
          <span>Din totalul orelor</span>
          <span>Cea mai folosită resursă</span>
        </div>
        {rows === undefined ? (
          <p className={styles.empty}>Se încarcă…</p>
        ) : rows.length === 0 ? (
          <p className={styles.empty}>Nicio rezervare aprobată sau finalizată în intervalul ales.</p>
        ) : (
          <ul className={styles.rows}>
            {rows.map((row) => {
              const share = totals.hours > 0 ? Math.round((row.reservedHours / totals.hours) * 100) : 0;
              return (
                <li key={`${row.teamId ?? 'none'}-${row.teamName}`} className={styles.row}>
                  <span className={styles.team}>{row.teamName}</span>
                  <span>{row.reservationsCount}</span>
                  <span>{formatHours(row.reservedHours)}</span>
                  <span className={styles.share}>
                    <span
                      className={styles.bar}
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={share}
                      aria-label={`${row.teamName}: ${share}% din ore`}
                    >
                      <span className={styles.fill} style={{width: `${share}%`}} />
                    </span>
                    <span className={styles.percent}>{share}%</span>
                  </span>
                  <span className={styles.resource}>{row.topResourceName ?? '—'}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

/** "38%", or one decimal under 10% so small usage does not show as 0%. */
function formatPercent(value: number): string {
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return `${rounded.toLocaleString('ro-RO')}%`;
}

interface StatProps {
  label: string;
  value: string;
  accent?: boolean;
  hint?: string;
}

function Stat({label, value, accent = false, hint}: StatProps) {
  return (
    <div className={styles.stat} title={hint}>
      <span className={styles.statLabel}>{label}</span>
      <span className={accent ? `${styles.statValue} ${styles.accent}` : styles.statValue}>{value}</span>
    </div>
  );
}
