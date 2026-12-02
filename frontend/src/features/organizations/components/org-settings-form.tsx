'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { updateOrganizationSchema } from '@erp/shared';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from '@/components/shared/submit-button';
import { useCan } from '@/components/shared/org-context';
import { applyServerErrors } from '@/lib/forms';
import { updateOrganization, uploadLogo } from '../actions';
import { LogoPicker } from './logo-picker';
import {
  BusinessFields,
  PreferenceFields,
  TaxAddressFields,
  type OrgFieldValues,
} from './org-fields';

export function OrgSettingsForm({
  organizationId,
  defaults,
  logoUrl,
}: {
  organizationId: string;
  defaults: OrgFieldValues;
  logoUrl: string | null;
}) {
  const router = useRouter();
  const canEdit = useCan('org.update');
  const form = useForm<OrgFieldValues>({
    resolver: zodResolver(updateOrganizationSchema) as unknown as Resolver<OrgFieldValues>,
    defaultValues: defaults,
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [logoPending, startLogo] = React.useTransition();

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await updateOrganization({ ...values, organizationId } as Parameters<
      typeof updateOrganization
    >[0]);
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) toast.error(res.error.message);
      return;
    }
    toast.success('Organization updated');
    form.reset(values);
    router.refresh();
  });

  const onLogo = (file: File | null, error?: string) => {
    if (error) {
      toast.error(error);
      return;
    }
    if (!file) return;
    startLogo(async () => {
      const fd = new FormData();
      fd.set('organizationId', organizationId);
      fd.set('file', file);
      const res = await uploadLogo(fd);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success('Logo updated');
      router.refresh();
    });
  };

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Logo</CardTitle>
          <CardDescription>Shown in the app and on invoice PDFs.</CardDescription>
        </CardHeader>
        <CardContent>
          <LogoPicker
            value={null}
            currentUrl={logoUrl}
            onChange={onLogo}
            disabled={!canEdit || logoPending}
          />
        </CardContent>
      </Card>
      <form onSubmit={onSubmit} noValidate className="grid gap-6">
        <fieldset disabled={!canEdit} className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Business</CardTitle>
            </CardHeader>
            <CardContent>
              <BusinessFields register={form.register} errors={errors} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Tax registration & address</CardTitle>
            </CardHeader>
            <CardContent>
              <TaxAddressFields register={form.register} errors={errors} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Preferences</CardTitle>
              <CardDescription>
                Default tax rates are managed under Tax rules (Phase 3).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PreferenceFields register={form.register} errors={errors} />
            </CardContent>
          </Card>
        </fieldset>
        {canEdit ? (
          <div className="flex justify-end">
            <SubmitButton pending={isSubmitting} disabled={!isDirty}>
              Save changes
            </SubmitButton>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Only owners and admins can edit organization settings.
          </p>
        )}
      </form>
    </div>
  );
}
