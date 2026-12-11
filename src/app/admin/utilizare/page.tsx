import type {Metadata} from 'next';

import {TeamUsage} from '@/components/admin/TeamUsage';

export const metadata: Metadata = {title: 'Utilizare pe echipe · RRM'};

/** Figma "Admin / Utilizare pe echipe". */
export default function UtilizarePage() {
  return <TeamUsage />;
}
