'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { assignableRoles, ROLE_LABELS, type OrgRole } from '@erp/shared';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOrg } from '@/components/shared/org-context';
import { initials } from '@/lib/utils';
import { changeMemberRole, removeMember } from '../actions';

export interface MemberRow {
  member_id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  role: OrgRole;
  status: 'active' | 'disabled';
  joined_at: string;
}

export function MembersTable({ members }: { members: MemberRow[] }) {
  const { org, user } = useOrg();
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [toRemove, setToRemove] = React.useState<MemberRow | null>(null);
  const roles = assignableRoles(org.role);
  const dateFmt = new Intl.DateTimeFormat(org.locale, {
    dateStyle: 'medium',
    timeZone: org.timezone,
  });

  const changeRole = (m: MemberRow, role: string) => {
    if (role === m.role) return;
    startTransition(async () => {
      const res = await changeMemberRole({
        organizationId: org.id,
        memberId: m.member_id,
        role: role as OrgRole,
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`${m.full_name ?? m.email} is now ${ROLE_LABELS[role as OrgRole]}`);
      router.refresh();
    });
  };

  const confirmRemove = () => {
    const m = toRemove;
    if (!m) return;
    startTransition(async () => {
      const res = await removeMember({ organizationId: org.id, memberId: m.member_id });
      setToRemove(null);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      if (m.user_id === user.id) {
        router.replace('/');
        return;
      }
      toast.success('Member removed');
      router.refresh();
    });
  };

  const canManage = (m: MemberRow) =>
    m.user_id !== user.id && roles.length > 0 && (m.role !== 'owner' || org.role === 'owner');

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Member</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="hidden sm:table-cell">Joined</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m) => (
            <TableRow key={m.member_id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarFallback>{initials(m.full_name ?? m.email)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {m.full_name ?? m.email}
                      {m.user_id === user.id && (
                        <span className="ml-1 text-xs text-muted-foreground">(you)</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={m.role === 'owner' ? 'default' : 'secondary'}>
                  {ROLE_LABELS[m.role]}
                </Badge>
                {m.status === 'disabled' && (
                  <Badge variant="outline" className="ml-1">
                    Disabled
                  </Badge>
                )}
              </TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">
                {dateFmt.format(new Date(m.joined_at))}
              </TableCell>
              <TableCell>
                {(canManage(m) || m.user_id === user.id) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={pending}
                        aria-label={`Actions for ${m.full_name ?? m.email}`}
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      {canManage(m) && (
                        <>
                          <DropdownMenuLabel>Change role</DropdownMenuLabel>
                          <DropdownMenuRadioGroup
                            value={m.role}
                            onValueChange={(r) => {
                              changeRole(m, r);
                            }}
                          >
                            {roles.map((r) => (
                              <DropdownMenuRadioItem key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                          <DropdownMenuSeparator />
                        </>
                      )}
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => {
                          setToRemove(m);
                        }}
                      >
                        <Trash2 /> {m.user_id === user.id ? 'Leave organization' : 'Remove member'}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog
        open={!!toRemove}
        onOpenChange={(o) => {
          if (!o) setToRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toRemove?.user_id === user.id ? `Leave ${org.name}?` : 'Remove member?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toRemove?.user_id === user.id
                ? 'You will lose access to this organization until someone invites you again.'
                : `${toRemove?.full_name ?? toRemove?.email ?? ''} will immediately lose access to ${org.name}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction destructive onClick={confirmRemove}>
              {toRemove?.user_id === user.id ? 'Leave' : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
