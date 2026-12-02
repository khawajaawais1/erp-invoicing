import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UpdatePasswordForm } from '@/features/auth/components/auth-forms';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Choose a new password' };

/** Reached from the recovery/invite email after /auth/confirm established a session. */
export default async function UpdatePasswordPage() {
  await requireUser();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Choose a password</CardTitle>
          <CardDescription>Use at least 10 characters with a letter and a number.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense>
            <UpdatePasswordForm />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
