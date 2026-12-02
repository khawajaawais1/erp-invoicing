'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Moon, Plus, Search, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { can } from '@erp/shared';
import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command';
import { MODULE_GROUPS } from '@/lib/modules';
import { MODULE_ICONS } from './icons';
import { useOrg } from './org-context';

/** ⌘K / Ctrl+K palette: jump to modules, switch org, toggle theme. Record search arrives with Phase 2. */
export function CommandPalette() {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { org, orgs } = useOrg();
  const { resolvedTheme, setTheme } = useTheme();

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <Button
        variant="outline"
        className="h-9 w-9 justify-start gap-2 px-2 text-muted-foreground sm:w-56 sm:px-3"
        onClick={() => {
          setOpen(true);
        }}
        aria-label="Search (Ctrl+K)"
      >
        <Search />
        <span className="hidden sm:inline">Search…</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">
          Ctrl K
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Type a command or search…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {MODULE_GROUPS.map((g) => {
            const items = g.items.filter((m) => !m.capability || can(org.role, m.capability));
            if (items.length === 0) return null;
            return (
              <CommandGroup key={g.label} heading={g.label}>
                {items.map((m) => {
                  const Icon = MODULE_ICONS[m.icon];
                  return (
                    <CommandItem
                      key={m.key}
                      value={`${m.label} ${(m.keywords ?? []).join(' ')}`}
                      onSelect={() => {
                        go(`/${org.slug}${m.path ? `/${m.path}` : ''}`);
                      }}
                    >
                      <Icon /> {m.label}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            );
          })}
          {orgs.length > 1 && (
            <CommandGroup heading="Switch organization">
              {orgs
                .filter((o) => o.slug !== org.slug)
                .map((o) => (
                  <CommandItem
                    key={o.id}
                    value={`switch ${o.name}`}
                    onSelect={() => {
                      go(`/${o.slug}`);
                    }}
                  >
                    {o.name}
                  </CommandItem>
                ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Actions">
            <CommandItem
              value="new organization create"
              onSelect={() => {
                go('/onboarding');
              }}
            >
              <Plus /> New organization
            </CommandItem>
            <CommandItem
              value="toggle theme dark light"
              onSelect={() => {
                setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
                setOpen(false);
              }}
            >
              {resolvedTheme === 'dark' ? <Sun /> : <Moon />} Toggle theme
              <CommandShortcut>Theme</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
