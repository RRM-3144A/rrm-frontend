// Team usage for administrators ("Utilizare pe echipe", E1-66):
// GET /approvals/usage — approved and completed reservations per team, for the
// resources the signed-in admin manages. The information is indicative; the system
// does not enforce any limit.

import {apiClient} from '@/lib/api';
import {apiUrl} from '@/lib/config';
import {addDays, parseTime, weekdayIndex} from '@/lib/dates';
import {ApiError} from '@/lib/errors';
import {readSession} from '@/lib/session';
import {useQuery} from '@/lib/store';
import type {Resource} from '@/lib/types';

export interface UsageFilters {
  /** "2026-11-01", local date, inclusive. */
  startDate: string;
  /** "2026-11-30", local date, inclusive. */
  endDate: string;
  /** `null` = all the resources the admin manages. */
  resourceId: number | null;
}

export interface TeamUsage {
  /** `null` for reservations made without a team ("Fără echipă"). */
  teamId: number | null;
  teamName: string;
  reservationsCount: number;
  reservedHours: number;
  topResourceName: string | null;
}

interface RawTeamUsage {
  team_id: number | null;
  team_name: string;
  reservations_count: number;
  reserved_hours: number;
  top_resource_name?: string | null;
}

/** Query parameters shared by GET /approvals/usage and its CSV export. */
export function usageQuery(filters: UsageFilters): Record<string, string | number | undefined> {
  return {
    start_date: filters.startDate,
    end_date: filters.endDate,
    resource_id: filters.resourceId ?? undefined,
  };
}

/** Usage rows, most hours first; `undefined` while loading. */
export function useTeamUsage(filters: UsageFilters): TeamUsage[] | undefined {
  const key = `usage:${filters.startDate}:${filters.endDate}:${filters.resourceId ?? 'all'}`;
  return useQuery(key, async () =>
    (await apiClient.get<RawTeamUsage[]>('/approvals/usage', {query: usageQuery(filters)})).map(
      (raw) => ({
        teamId: raw.team_id,
        teamName: raw.team_name,
        reservationsCount: raw.reservations_count,
        reservedHours: raw.reserved_hours,
        topResourceName: raw.top_resource_name ?? null,
      }),
    ),
  );
}

/** "2026-11-20" for <input type="date">, in local time. */
export function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function fromDateInput(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** The current calendar month, as the default interval. */
export function currentMonth(today = new Date()): {startDate: string; endDate: string} {
  return {
    startDate: toDateInput(new Date(today.getFullYear(), today.getMonth(), 1)),
    endDate: toDateInput(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
  };
}

/**
 * Team-hours the resources could host in the interval: opening hours of each day ×
 * the number of teams allowed at the same time. Maintenance is not subtracted, so the
 * occupancy derived from it is a lower bound, like the rest of the page (indicative).
 */
export function capacityHours(resources: Resource[], startDate: string, endDate: string): number {
  const last = fromDateInput(endDate);
  let hours = 0;
  for (let day = fromDateInput(startDate); day <= last; day = addDays(day, 1)) {
    const weekday = weekdayIndex(day);
    for (const resource of resources) {
      for (const interval of resource.schedule) {
        if (interval.weekday === weekday) {
          const minutes = parseTime(interval.endTime) - parseTime(interval.startTime);
          hours += (minutes / 60) * resource.maxConcurrentTeams;
        }
      }
    }
  }
  return hours;
}

/** "3,5" – Romanian decimal comma, at most one decimal. */
export function formatHours(hours: number): string {
  return (Math.round(hours * 10) / 10).toLocaleString('ro-RO');
}

/**
 * Downloads GET /approvals/usage/export (E1-67) as a file. A plain link cannot send the
 * JWT, so the CSV is fetched with the Authorization header and saved from a blob URL.
 */
export async function downloadUsageCsv(filters: UsageFilters): Promise<void> {
  const url = new URL(`${apiUrl.replace(/\/+$/, '')}/approvals/usage/export`);
  for (const [key, value] of Object.entries(usageQuery(filters))) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }
  const token = readSession()?.token;
  let response: Response;
  try {
    response = await fetch(url, {headers: token ? {Authorization: `Bearer ${token}`} : {}});
  } catch {
    throw new ApiError(0, 'Nu s-a putut contacta serverul backend.');
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      response.status === 403
        ? 'Nu ai permisiunea de a exporta aceste date.'
        : 'Exportul nu a reușit. Încearcă din nou.',
    );
  }
  const name =
    response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    `rrm-utilizare-${filters.startDate}_${filters.endDate}.csv`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await response.blob());
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
