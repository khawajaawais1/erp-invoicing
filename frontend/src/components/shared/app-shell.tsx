'use client';
import * as React from 'react';
import Link from 'next/link';
import { Menu, PanelLeftClose, PanelLeftOpen, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { Breadcrumbs } from './breadcrumbs';
import { CommandPalette } from './command-palette';
import { NotificationsButton } from './notifications-button';
import { useOrg } from './org-context';
import { OrgSwitcher } from './org-switcher';
import { SidebarNav } from './sidebar-nav';
import { ThemeToggle } from './theme-toggle';
import { UserMenu } from './user-menu';

const COLLAPSE_KEY = 'erp.sidebar.collapsed';

function Brand({ collapsed }: { collapsed?: boolean }) {
  const { org } = useOrg();
  return (
    <Link
      href={`/${org.slug}`}
      className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4 font-semibold"
    >
      <ReceiptText className="size-5 text-primary" aria-hidden />
      {!collapsed && <span>Digital Invoicing</span>}
    </Link>
  );
}

/** ERP layout: collapsible sidebar (sheet on mobile) + top bar. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex print:hidden',
          collapsed ? 'w-14' : 'w-60',
        )}
      >
        <Brand collapsed={collapsed} />
        <div className="flex-1 overflow-y-auto">
          <SidebarNav collapsed={collapsed} />
        </div>
        <div className="border-t border-sidebar-border p-2">
          <Button
            variant="ghost"
            size="sm"
            className={cn('w-full', collapsed ? 'justify-center px-0' : 'justify-start')}
            onClick={toggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen />
            ) : (
              <>
                <PanelLeftClose /> Collapse
              </>
            )}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-4 print:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" aria-describedby={undefined}>
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <Brand />
              <div className="overflow-y-auto">
                <SidebarNav
                  onNavigate={() => {
                    setMobileOpen(false);
                  }}
                />
              </div>
            </SheetContent>
          </Sheet>
          <OrgSwitcher />
          <div className="mx-2 hidden h-5 w-px bg-border md:block" />
          <Breadcrumbs />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <CommandPalette />
            <NotificationsButton />
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            <UserMenu />
          </div>
        </header>
        <main id="main" className="min-w-0 flex-1 p-4 sm:p-6 print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
