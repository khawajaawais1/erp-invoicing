import type { Metadata } from 'next';
import { can } from '@erp/shared';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { InviteDialog } from '@/features/members/components/invite-dialog';
import { MembersTable } from '@/features/members/components/members-table';
import { PendingInvitations } from '@/features/members/components/pending-invitations';
import { listMembers, listPendingInvitations } from '@/features/members/queries';
import { requireOrg } from '@/lib/auth';

export const metadata: Metadata = { title: 'Users & roles' };

export default async function MembersPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { org, role } = await requireOrg(orgSlug);
  const manage = can(role, 'members.manage');
  const [members, invitations] = await Promise.all([
    listMembers(org.id),
    manage ? listPendingInvitations(org.id) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Owners and admins manage access. Roles are enforced by the database on every request."
        actions={manage ? <InviteDialog /> : undefined}
      />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
            <CardDescription>
              {members.length} {members.length === 1 ? 'person has' : 'people have'} access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MembersTable members={members} />
          </CardContent>
        </Card>
        {manage && (
          <Card>
            <CardHeader>
              <CardTitle>Pending invitations</CardTitle>
            </CardHeader>
            <CardContent>
              <PendingInvitations invitations={invitations} />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>What each role can do</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium">Owner</dt>
                <dd className="text-muted-foreground">
                  Everything, including ownership and deletion.
                </dd>
              </div>
              <div>
                <dt className="font-medium">Admin</dt>
                <dd className="text-muted-foreground">Everything except ownership changes.</dd>
              </div>
              <div>
                <dt className="font-medium">Accountant</dt>
                <dd className="text-muted-foreground">
                  Invoices, payments, tax rules, closing months.
                </dd>
              </div>
              <div>
                <dt className="font-medium">Sales</dt>
                <dd className="text-muted-foreground">Customers, quotations and sales invoices.</dd>
              </div>
              <div>
                <dt className="font-medium">Inventory</dt>
                <dd className="text-muted-foreground">Products, stock, purchases and vehicles.</dd>
              </div>
              <div>
                <dt className="font-medium">Viewer</dt>
                <dd className="text-muted-foreground">Read-only access and reports.</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
