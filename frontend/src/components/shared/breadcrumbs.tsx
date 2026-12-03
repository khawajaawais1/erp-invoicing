'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { findModule } from '@/lib/modules';
import { useOrg } from './org-context';

const SEGMENT_LABELS: Record<string, string> = {
  profile: 'Profile',
  members: 'Users & roles',
  new: 'New',
  import: 'Import',
  edit: 'Edit',
  aging: 'Aging',
  movements: 'Movements',
  fbr: 'FBR e-invoicing',
  documents: 'Documents',
  sales: 'Sales',
  purchases: 'Purchases',
  'sales-tax': 'Sales tax',
  stock: 'Stock',
  withholding: 'Tax withheld',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Breadcrumbs derived from the URL + module registry. */
export function Breadcrumbs() {
  const { org } = useOrg();
  const pathname = usePathname();
  const sub = pathname.replace(new RegExp(`^/${org.slug}/?`), '');
  const segments = sub.split('/').filter(Boolean);
  const crumbs: { href: string; label: string }[] = [{ href: `/${org.slug}`, label: 'Dashboard' }];
  segments.forEach((_, i) => {
    const path = segments.slice(0, i + 1).join('/');
    const mod = findModule(path);
    const label =
      mod?.path === path
        ? mod.label
        : UUID.test(segments[i] ?? '')
          ? 'Details'
          : (SEGMENT_LABELS[segments[i] ?? ''] ?? decodeURIComponent(segments[i] ?? ''));
    crumbs.push({ href: `/${org.slug}/${path}`, label });
  });

  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
      <ol className="flex items-center gap-1 text-sm text-muted-foreground">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.href} className="flex min-w-0 items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
              {last ? (
                <span aria-current="page" className="truncate font-medium text-foreground">
                  {c.label}
                </span>
              ) : (
                <Link href={c.href} className="truncate hover:text-foreground">
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
