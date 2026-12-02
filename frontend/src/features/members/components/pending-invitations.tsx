'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { ROLE_LABELS, type OrgRole } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOrg } from '@/components/shared/org-context';
import { revokeInvitation } from '../actions';

export interface InvitationRow {
  id: string;
  email: string;
  role: OrgRole;
  expires_at: string;
}

export function PendingInvitations({ invitations }: { invitations: InvitationRow[] }) {
  const { org } = useOrg();
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const fmt = new Intl.DateTimeFormat(org.locale, { dateStyle: 'medium', timeZone: org.timezone });

  if (invitations.length === 0)
    return <p className="text-sm text-muted-foreground">No pending invitations.</p>;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead className="hidden sm:table-cell">Expires</TableHead>
          <TableHead className="w-12">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invitations.map((i) => {
          const expired = new Date(i.expires_at) < new Date();
          return (
            <TableRow key={i.id}>
              <TableCell className="font-medium">{i.email}</TableCell>
              <TableCell>
                <Badge variant="secondary">{ROLE_LABELS[i.role]}</Badge>
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                {expired ? (
                  <Badge variant="warning">Expired</Badge>
                ) : (
                  <span className="text-muted-foreground">
                    {fmt.format(new Date(i.expires_at))}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={pending}
                  aria-label={`Revoke invitation for ${i.email}`}
                  onClick={() => {
                    startTransition(async () => {
                      const res = await revokeInvitation({
                        organizationId: org.id,
                        invitationId: i.id,
                      });
                      if (!res.ok) {
                        toast.error(res.error.message);
                        return;
                      }
                      toast.success('Invitation revoked');
                      router.refresh();
                    });
                  }}
                >
                  <X />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
