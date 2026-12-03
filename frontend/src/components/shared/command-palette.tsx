'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Moon, Package, Plus, Search, Sun, UserRound } from 'lucide-react';
import { useTheme } from 'next-themes';
import { can, canCreateOrganization } from '@erp/shared';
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
import { searchParties } from '@/features/parties/actions';
import { searchProducts, type ProductSearchResult } from '@/features/products/actions';
import { MODULE_ICONS } from './icons';
import { useOrg } from './org-context';

/** ⌘K / Ctrl+K palette: jump to modules, switch org, toggle theme. Record search arrives with Phase 2. */
export function CommandPalette() {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { org, orgs } = useOrg();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = React.useState('');
  const [products, setProducts] = React.useState<ProductSearchResult[]>([]);
  const [parties, setParties] = React.useState<
    { id: string; name: string; code: string | null; is_customer: boolean }[]
  >([]);

  // Record search (debounced, server-side, RLS-scoped).
  React.useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setProducts([]);
      setParties([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      void Promise.all([
        searchProducts({ organizationId: org.id, q }),
        searchParties({ organizationId: org.id, q }),
      ]).then(([p, c]) => {
        if (cancelled) return;
        setProducts(p.ok ? p.data.slice(0, 6) : []);
        setParties(c.ok ? c.data.slice(0, 6) : []);
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, open, org.id]);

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
    setQuery('');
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
        aria-keyshortcuts="Control+K"
      >
        <Search />
        <span className="sr-only sm:not-sr-only">Search…</span>
        <kbd
          aria-hidden
          className="ml-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline"
        >
          Ctrl K
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Search products, customers, pages…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {products.length > 0 && (
            <CommandGroup heading="Products">
              {products.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`product ${p.id} ${p.name} ${p.sku} ${query}`}
                  onSelect={() => {
                    go(`/${org.slug}/products/${p.id}`);
                  }}
                >
                  <Package /> {p.name}
                  <CommandShortcut className="font-mono tracking-normal">{p.sku}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {parties.length > 0 && (
            <CommandGroup heading="Customers & suppliers">
              {parties.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`party ${p.id} ${p.name} ${p.code ?? ''} ${query}`}
                  onSelect={() => {
                    go(`/${org.slug}/${p.is_customer ? 'customers' : 'suppliers'}/${p.id}`);
                  }}
                >
                  <UserRound /> {p.name}
                  {p.code && (
                    <CommandShortcut className="font-mono tracking-normal">
                      {p.code}
                    </CommandShortcut>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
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
            {canCreateOrganization(orgs.map((o) => o.role)) && (
              <CommandItem
                value="new organization create"
                onSelect={() => {
                  go('/onboarding');
                }}
              >
                <Plus /> New organization
              </CommandItem>
            )}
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
