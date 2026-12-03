'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { canCreateOrganization, ROLE_LABELS } from '@erp/shared';
import { switchOrganization } from '@/features/organizations/actions';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials } from '@/lib/utils';
import { useOrg } from './org-context';

export function OrgSwitcher() {
  const { org, orgs } = useOrg();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function select(id: string, slug: string) {
    if (slug === org.slug) return;
    startTransition(async () => {
      const res = await switchOrganization({ organizationId: id });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      router.push(`/${slug}`);
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-9 max-w-40 min-w-0 gap-2 px-2 sm:max-w-64"
          disabled={pending}
        >
          <Avatar className="size-6 rounded-md" aria-hidden>
            {org.logoUrl && <AvatarImage src={org.logoUrl} alt="" />}
            <AvatarFallback className="rounded-md text-[10px]">{initials(org.name)}</AvatarFallback>
          </Avatar>
          <span className="truncate font-medium">{org.name}</span>
          <span className="sr-only">: switch organization</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        {orgs.map((o) => (
          <DropdownMenuItem
            key={o.id}
            onSelect={() => {
              select(o.id, o.slug);
            }}
          >
            <span className="truncate">{o.name}</span>
            <span className="ml-auto text-xs text-muted-foreground">{ROLE_LABELS[o.role]}</span>
            {o.slug === org.slug && <Check className="text-primary" />}
          </DropdownMenuItem>
        ))}
        {canCreateOrganization(orgs.map((o) => o.role)) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                router.push('/onboarding');
              }}
            >
              <Plus /> New organization
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
