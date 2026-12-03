'use client';
import Link from 'next/link';
import { LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { ROLE_LABELS } from '@erp/shared';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { initials } from '@/lib/utils';
import { useOrg } from './org-context';

export function UserMenu() {
  const { user, org } = useOrg();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <span className="sr-only">Account menu</span>
          <Avatar className="size-8" aria-hidden>
            <AvatarFallback>{initials(user.fullName ?? user.email)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium text-foreground">
            {user.fullName ?? 'Account'}
          </p>
          <p className="truncate text-xs">{user.email}</p>
          <p className="mt-1 text-xs">Role: {ROLE_LABELS[org.role]}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/${org.slug}/settings/profile`}>
            <UserRound /> Profile
          </Link>
        </DropdownMenuItem>
        {user.isPlatformAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <ShieldCheck /> Platform admin
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <form action="/auth/signout" method="post">
          <DropdownMenuItem asChild variant="destructive">
            <button type="submit" className="w-full">
              <LogOut /> Sign out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
