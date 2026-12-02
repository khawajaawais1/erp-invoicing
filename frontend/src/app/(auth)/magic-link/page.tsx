import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { MagicLinkForm } from '@/features/auth/components/auth-forms';

export const metadata: Metadata = { title: 'Email sign-in link' };

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Email sign-in link</CardTitle>
        <CardDescription>We&apos;ll email you a one-time link to sign in.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense>
          <MagicLinkForm />
        </Suspense>
      </CardContent>
      <CardFooter className="flex-col gap-2 text-sm text-muted-foreground">
        <Link href="/login" className="underline-offset-4 hover:underline">
          Sign in with a password
        </Link>
      </CardFooter>
    </Card>
  );
}
