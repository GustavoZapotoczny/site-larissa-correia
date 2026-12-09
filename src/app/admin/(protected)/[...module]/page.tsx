import { notFound } from 'next/navigation';
import { PlannedModule } from '@/components/admin/Primitives';
import { adminNavigation } from '@/lib/admin/navigation';
import { requireAdmin } from '@/lib/admin/session';

export default async function PlannedPage({ params }: { params: Promise<{ module: string[] }> }) {
  await requireAdmin();
  const path = (await params).module.join('/');
  const category = adminNavigation.find(({ items }) => items.some((item) => item.path === path && item.plan));
  const item = category?.items.find((item) => item.path === path);
  if (!category || !item?.plan) notFound();
  await requireAdmin(item.permission);
  return <PlannedModule title={item.name} category={category.label} {...item.plan}/>;
}
