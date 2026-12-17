import type {Metadata} from 'next';

import {AdminProfile} from '@/components/admin/AdminProfile';

export const metadata: Metadata = {title: 'Profil · RRM'};

/** Figma "Admin / Profil administrator" (E1-71). */
export default function ProfilAdminPage() {
  return <AdminProfile />;
}
