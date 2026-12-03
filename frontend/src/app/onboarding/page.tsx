import type { Metadata } from 'next';
import Link from 'next/link';
import { ReceiptText } from 'lucide-react';
import { canCreateOrganization } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { OnboardingWizard } from '@/features/organizations/components/onboarding-wizard';
import { getMyOrganizations, requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Set up your business' };

export default async function OnboardingPage() {
  await requireUser();
  const orgs = await getMyOrganizations();
  return (
    <div className="flex min-h-dvh flex-col items-center bg-muted/40 p-4 py-10">
      <div className="mb-6 flex w-full max-w-2xl items-center justify-between">
        <span className="flex items-center gap-2 font-semibold">
          <ReceiptText className="size-6 text-primary" aria-hidden /> Digital Invoicing
        </span>
        {orgs.length > 0 && (
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
            Cancel
          </Link>
        )}
      </div>
      {canCreateOrganization(orgs.map((o) => o.role)) ? (
        <>
          <h1 className="sr-only">Set up your business</h1>
          <OnboardingWizard />
        </>
      ) : (
        <div className="w-full max-w-2xl rounded-lg border bg-background p-6 text-sm">
          <h1 className="mb-2 text-lg font-semibold">Only owners can create an organization</h1>
          <p className="mb-4 text-muted-foreground">
            You are a member of {orgs.map((o) => o.name).join(', ')}. Ask your company owner if a
            new organization is needed.
          </p>
          <Button asChild>
            <Link href="/">Back to your company</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
