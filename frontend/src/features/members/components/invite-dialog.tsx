'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Copy, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { z } from 'zod';
import { assignableRoles, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField, fieldAria } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { applyServerErrors } from '@/lib/forms';
import { inviteMember } from '../actions';
import { inviteMemberSchema } from '../schemas';

export function InviteDialog() {
  const { org } = useOrg();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [result, setResult] = React.useState<{ link: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = React.useState(false);
  const roles = assignableRoles(org.role).filter((r) => r !== 'owner');

  const form = useForm<
    z.input<typeof inviteMemberSchema>,
    unknown,
    z.output<typeof inviteMemberSchema>
  >({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: { organizationId: org.id, email: '', role: 'viewer' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await inviteMember(values);
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) toast.error(res.error.message);
      return;
    }
    setResult(res.data);
    router.refresh();
  });

  const reset = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setResult(null);
      setCopied(false);
      form.reset({ organizationId: org.id, email: '', role: 'viewer' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Invite member
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a team member</DialogTitle>
          <DialogDescription>
            They&apos;ll join {org.name} with the role you choose. Invitations expire after 7 days.
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="grid gap-3">
            <Alert variant="success">
              <Check />
              <div>
                {result.emailed
                  ? 'Invitation email sent.'
                  : 'Invitation created. Share this link with them:'}
              </div>
            </Alert>
            <div className="flex gap-2">
              <Input
                readOnly
                value={result.link}
                aria-label="Invitation link"
                onFocus={(e) => {
                  e.currentTarget.select();
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Copy link"
                onClick={async () => {
                  await navigator.clipboard.writeText(result.link);
                  setCopied(true);
                }}
              >
                {copied ? <Check /> : <Copy />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              This link is shown only once. Anyone signed in with the invited email can use it.
            </p>
            <DialogFooter>
              <Button
                onClick={() => {
                  reset(false);
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <FormField id="invite-email" label="Email" error={errors.email?.message}>
              <Input
                type="email"
                autoFocus
                {...fieldAria('invite-email', errors.email?.message)}
                {...form.register('email')}
              />
            </FormField>
            <FormField id="invite-role" label="Role" error={errors.role?.message}>
              <NativeSelect id="invite-role" {...form.register('role')}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {ROLE_DESCRIPTIONS[form.watch('role')]}
              </p>
            </FormField>
            <DialogFooter>
              <SubmitButton pending={isSubmitting}>Send invitation</SubmitButton>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
