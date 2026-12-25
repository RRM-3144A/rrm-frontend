import type {Metadata} from 'next';

import {StudentProfile} from '@/components/profile/StudentProfile';

export const metadata: Metadata = {title: 'Profil · RRM'};

export default function ProfilPage() {
  return <StudentProfile />;
}
