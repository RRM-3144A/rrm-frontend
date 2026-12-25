// Waitlist entries of the signed-in user: GET /waitlist, POST /waitlist and
// DELETE /waitlist/{id}.

import {apiClient} from '@/lib/api';
import {fetchResources, mapWaitlistEntry} from '@/lib/backend';
import type {RawWaitlistEntry} from '@/lib/backend';
import {mutate, useQuery} from '@/lib/store';
import type {WaitlistCreate, WaitlistEntry} from '@/lib/types';

export type WaitlistStatus = 'active' | 'notified' | 'expired';

/** A waitlist entry enriched with the resource's name and location. */
export interface WaitlistDetails extends WaitlistEntry {
  resourceName: string;
  resourceLocation: string | null;
  resourceFound: boolean;
}

export function waitlistStatus(entry: WaitlistEntry, now = new Date()): WaitlistStatus {
  if (entry.notifiedAt !== null) {
    return 'notified';
  }
  if (new Date(entry.endAt) <= now) {
    return 'expired';
  }
  return 'active';
}

async function fetchMyWaitlist(): Promise<WaitlistDetails[]> {
  const [raw, resources] = await Promise.all([
    apiClient.get<RawWaitlistEntry[]>('/waitlist'),
    fetchResources(),
  ]);
  const byId = new Map(resources.map((r) => [r.id, r]));
  return raw
    .map((entry) => {
      const resource = byId.get(entry.resource_id);
      return {
        ...mapWaitlistEntry(entry),
        resourceName: resource?.name ?? `Resursa #${entry.resource_id}`,
        resourceLocation: resource?.location ?? null,
        resourceFound: resource !== undefined,
      };
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

/** The signed-in user's waitlist entries, earliest first; `undefined` while loading. */
export function useMyWaitlist(): WaitlistDetails[] | undefined {
  return useQuery('waitlist:me', fetchMyWaitlist);
}

/** POST /waitlist: adds the signed-in user to the waitlist of a full slot. */
export async function joinWaitlist(input: WaitlistCreate): Promise<WaitlistEntry> {
  const raw = await mutate(() =>
    apiClient.post<RawWaitlistEntry>('/waitlist', {
      resource_id: input.resourceId,
      start_at: new Date(input.startAt).toISOString(),
      end_at: new Date(input.endAt).toISOString(),
    }),
  );
  return mapWaitlistEntry(raw);
}

/** DELETE /waitlist/{id}: removes the signed-in user's waitlist entry. */
export async function leaveWaitlist(id: number): Promise<void> {
  await mutate(() => apiClient.delete<void>(`/waitlist/${id}`));
}
