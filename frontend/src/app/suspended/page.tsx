import Link from 'next/link';
import { Ban } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function SuspendedPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <Ban className="size-8 text-destructive" aria-hidden />
      <h1 className="text-2xl font-semibold">Organization suspended</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Access to this organization has been suspended by the platform administrator. Contact
        support to restore it.
      </p>
      <Button asChild variant="outline">
        <Link href="/">Switch organization</Link>
      </Button>
    </div>
  );
}
