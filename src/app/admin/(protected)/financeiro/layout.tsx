import type { ReactNode } from 'react';
import { FinanceNavigation } from '@/components/admin/FinanceNavigation';
import { requireAdmin } from '@/lib/admin/session';

export default async function FinanceLayout({children}:{children:ReactNode}) {
  const {profile}=await requireAdmin();
  return <><FinanceNavigation profile={profile}/>{children}</>;
}
