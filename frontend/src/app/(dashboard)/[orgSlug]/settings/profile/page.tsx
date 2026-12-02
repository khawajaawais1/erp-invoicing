import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';
import { UpdatePasswordForm } from '@/features/auth/components/auth-forms';
import { ProfileForm } from '@/features/auth/components/profile-form';
import { requireOrg } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfilePage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { userId, email } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();

  return (
    <>
      <PageHeader title="Your profile" description={email} />
      <div className="grid max-w-2xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Name</CardTitle>
          </CardHeader>
          <CardContent>
            <ProfileForm fullName={data?.full_name ?? ''} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Password</CardTitle>
            <CardDescription>Change the password you use to sign in.</CardDescription>
          </CardHeader>
          <CardContent className="max-w-md">
            <Suspense>
              <UpdatePasswordForm />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
