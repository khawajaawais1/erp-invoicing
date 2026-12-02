'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { can } from '@erp/shared';
import { cn } from '@/lib/utils';
import { CURRENT_PHASE, findModule, MODULE_GROUPS } from '@/lib/modules';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { MODULE_ICONS } from './icons';
import { useOrg } from './org-context';

/** Grouped module navigation. `collapsed` shows icons only with tooltips. */
export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { org } = useOrg();
  const pathname = usePathname();
  const sub = pathname.replace(new RegExp(`^/${org.slug}`), '');
  const active = findModule(sub);

  return (
    <nav aria-label="Modules" className="flex flex-col gap-4 px-2 py-3">
      {MODULE_GROUPS.map((group) => {
        const items = group.items.filter((m) => !m.capability || can(org.role, m.capability));
        if (items.length === 0) return null;
        return (
          <div key={group.label} className="flex flex-col gap-0.5">
            {!collapsed && (
              <p className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {group.label}
              </p>
            )}
            {items.map((m) => {
              const Icon = MODULE_ICONS[m.icon];
              const isActive = active?.key === m.key;
              const soon = m.phase > CURRENT_PHASE;
              const link = (
                <Link
                  key={m.key}
                  href={`/${org.slug}${m.path ? `/${m.path}` : ''}`}
                  onClick={onNavigate}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent',
                    isActive && 'bg-sidebar-accent font-medium text-foreground',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  {collapsed ? (
                    <span className="sr-only">{m.label}</span>
                  ) : (
                    <span className="truncate">{m.label}</span>
                  )}
                  {!collapsed && soon && (
                    <span className="ml-auto rounded bg-muted px-1.5 text-[10px] text-muted-foreground">
                      soon
                    </span>
                  )}
                </Link>
              );
              return collapsed ? (
                <Tooltip key={m.key}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{m.label}</TooltipContent>
                </Tooltip>
              ) : (
                link
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
