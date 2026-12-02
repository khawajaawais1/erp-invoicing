'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { acceptInvitation } from '../actions';

export function AcceptInviteButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="grid gap-3">
      {error && <Alert variant="destructive">{error}</Alert>}
      <Button
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const res = await acceptInvitation({ token });
            if (!res.ok) {
              setError(res.error.message);
              return;
            }
            router.replace(`/${res.data.slug}`);
            router.refresh();
          });
        }}
      >
        {pending ? 'Joining…' : 'Accept and join'}
      </Button>
    </div>
  );
}
