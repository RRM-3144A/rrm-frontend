import type {Metadata} from 'next';

import {MyWaitlist} from '@/components/reservations/MyWaitlist';

export const metadata: Metadata = {title: 'Lista de așteptare · RRM'};

export default function ListaAsteptarePage() {
  return <MyWaitlist />;
}
