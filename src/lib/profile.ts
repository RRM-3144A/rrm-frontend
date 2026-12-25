// Profile mutations for the signed-in user: PATCH /users/me.

import {apiClient} from '@/lib/api';
import {mapUser} from '@/lib/backend';
import type {RawUser} from '@/lib/backend';
import {mutate} from '@/lib/store';
import type {NotificationPreferences, UserSummary} from '@/lib/types';

/** PATCH /users/me: saves the signed-in user's e-mail notification preferences. */
export async function updateMyPreferences(
  prefs: NotificationPreferences,
): Promise<UserSummary> {
  const raw = await mutate(() =>
    apiClient.patch<RawUser>('/users/me', {
      notify_decision: prefs.notifyDecision,
      notify_training: prefs.notifyTraining,
      notify_waitlist: prefs.notifyWaitlist,
      notify_reminder: prefs.notifyReminder,
      notify_maintenance: prefs.notifyMaintenance,
    }),
  );
  return mapUser(raw);
}
