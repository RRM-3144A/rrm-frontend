// Maintenance windows of a resource: GET / POST /resources/{id}/maintenance and
// DELETE /resources/{id}/maintenance/{mid}. Approved reservations that overlap a new
// window are flagged for review by the backend (they appear as "Reanalizare" in
// "Cereri primite").

import {useMemo} from 'react';

import {useUpcomingReservations} from '@/lib/administration';
import {apiClient} from '@/lib/api';
import {mapMaintenance} from '@/lib/backend';
import type {RawMaintenance, RawReservation} from '@/lib/backend';
import {mutate, useQuery} from '@/lib/store';
import type {MaintenanceWindow} from '@/lib/types';


export interface MaintenanceCreate {
  startAt: string;
  endAt: string;
  reason: string;
}

/** Active windows of a resource that have not ended yet, by start; `undefined` while loading. */
export function useMaintenanceWindows(resourceId: number): MaintenanceWindow[] | undefined {
  const windows = useQuery(`maintenance:${resourceId}`, async () =>
    (await apiClient.get<RawMaintenance[]>(`/resources/${resourceId}/maintenance`)).map(
      mapMaintenance,
    ),
  );
  return useMemo(() => {
    if (!windows) {
      return undefined;
    }
    const now = new Date();
    return windows
      .filter((m) => !m.cancelledAt && new Date(m.endAt) > now)
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }, [windows]);
}

/**
 * Exact count of approved upcoming reservations of a resource that overlap an interval
 * (they get flagged for review if a maintenance window is added there), from
 * GET /resources/{id}/reservations?upcoming=true.
 */
export function useAffectedReservations(resourceId: number, startAt: string, endAt: string): number {
  const upcoming = useUpcomingReservations(resourceId);
  return useMemo(() => {
    if (!upcoming || !startAt || !endAt) {
      return 0;
    }
    const windowStart = new Date(startAt).getTime();
    const windowEnd = new Date(endAt).getTime();
    if (Number.isNaN(windowStart) || Number.isNaN(windowEnd) || windowEnd <= windowStart) {
      return 0;
    }
    return upcoming.filter((r) => {
      if (r.status !== 'APPROVED') {
        return false;
      }
      const resStart = new Date(r.start_at).getTime();
      const resEnd = new Date(r.end_at).getTime();
      return resStart < windowEnd && windowStart < resEnd;
    }).length;
  }, [upcoming, startAt, endAt]);
}


async function reviewCount(resourceId: number): Promise<number> {
  const raw = await apiClient.get<RawReservation[]>('/reservations/needs-review', {
    query: {resource_id: resourceId},
  });
  return raw.length;
}

/** POST /resources/{id}/maintenance; `flagged` = approved reservations now under review. */
export async function addMaintenance(
  resourceId: number,
  input: MaintenanceCreate,
): Promise<{window: MaintenanceWindow; flagged: number}> {
  const before = await reviewCount(resourceId).catch(() => 0);
  const raw = await mutate(() =>
    apiClient.post<RawMaintenance>(`/resources/${resourceId}/maintenance`, {
      start_at: new Date(input.startAt).toISOString(),
      end_at: new Date(input.endAt).toISOString(),
      reason: input.reason.trim(),
    }),
  );
  const after = await reviewCount(resourceId).catch(() => before);
  return {window: mapMaintenance(raw), flagged: Math.max(after - before, 0)};
}

/** DELETE /resources/{id}/maintenance/{mid}: cancels the window. */
export async function cancelMaintenance(resourceId: number, maintenanceId: number): Promise<void> {
  await mutate(() => apiClient.delete<void>(`/resources/${resourceId}/maintenance/${maintenanceId}`));
}
