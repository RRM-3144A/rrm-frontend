'use client';

import {useState} from 'react';

import {ResourceCalendar} from '@/components/calendar/ResourceCalendar';
import {ReservationDialog} from '@/components/reservations/ReservationDialog';
import {WaitlistDialog} from '@/components/reservations/WaitlistDialog';
import type {Resource} from '@/lib/types';

type ChosenInterval = {start: Date; end: Date; mode: 'reservation' | 'waitlist'};

/** The resource calendar plus the reservation and waitlist dialogs. */
export function ResourceBooking({resource}: {resource: Resource}) {
  const [chosen, setChosen] = useState<ChosenInterval | null>(null);

  return (
    <>
      <ResourceCalendar
        resource={resource}
        onContinue={(start, end) => setChosen({start, end, mode: 'reservation'})}
        onJoinWaitlist={(start, end) => setChosen({start, end, mode: 'waitlist'})}
      />
      {chosen?.mode === 'reservation' && (
        <ReservationDialog
          resource={resource}
          start={chosen.start}
          end={chosen.end}
          onClose={() => setChosen(null)}
        />
      )}
      {chosen?.mode === 'waitlist' && (
        <WaitlistDialog
          resource={resource}
          start={chosen.start}
          end={chosen.end}
          onClose={() => setChosen(null)}
        />
      )}
    </>
  );
}
