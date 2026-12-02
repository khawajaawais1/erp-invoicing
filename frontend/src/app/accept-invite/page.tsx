import type { Metadata } from 'next';
import Link from 'next/link';
import { MailX, Users } from 'lucide-react';
import { ROLE_LABELS } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AcceptInviteButton } from '@/features/members/components/accept-invite-button';
import { getInvitationPreview } from '@/features/members/queries';
import { getUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Invitation' };

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const valid = !!token && /^[A-Za-z0-9_-]{32,128}$/.test(token);
  const preview = valid ? await getInvitationPreview(token) : null;
  const user = await getUser();
  const here = `/accept-invite?token=${token ?? ''}`;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        {!preview?.is_valid ? (
          <CardHeader>
            <MailX className="mb-2 size-6 text-muted-foreground" aria-hidden />
            <CardTitle>Invitation unavailable</CardTitle>
            <CardDescription>
              This invitation is invalid, expired, revoked or already used. Ask an admin for a new
              one.
            </CardDescription>
          </CardHeader>
        ) : (
          <>
            <CardHeader>
              <Users className="mb-2 size-6 text-primary" aria-hidden />
              <CardTitle>Join {preview.organization_name}</CardTitle>
              <CardDescription>
                You&apos;ve been invited as <strong>{ROLE_LABELS[preview.role]}</strong>. The
                invitation was sent to <strong>{preview.email}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {user ? (
                user.email?.toLowerCase() === preview.email.toLowerCase() ? (
                  <AcceptInviteButton token={token ?? ''} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    You&apos;re signed in as <strong>{user.email}</strong>. Sign out and sign in as{' '}
                    {preview.email} to accept.
                  </p>
                )
              ) : (
                <>
                  <Button asChild>
                    <Link href={`/login?next=${encodeURIComponent(here)}`}>Sign in to accept</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href={`/signup?next=${encodeURIComponent(here)}`}>Create an account</Link>
                  </Button>
                </>
              )}
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
