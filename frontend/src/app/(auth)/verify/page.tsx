import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Link problem' };

/** Landing page when an emailed link is invalid or expired. */
export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <Card>
      <CardHeader>
        <AlertTriangle className="mb-2 size-6 text-warning" aria-hidden />
        <CardTitle className="text-xl">This link didn&apos;t work</CardTitle>
        <CardDescription>
          {error === 'expired'
            ? 'The link has expired or was already used.'
            : 'The link is invalid. Email links can be used once and expire after an hour.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Button asChild>
          <Link href="/magic-link">Send a new sign-in link</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
