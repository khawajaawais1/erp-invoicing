'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, ArchiveRestore } from 'lucide-react';
import { toast } from 'sonner';
import { partySchema, PROVINCE_LABELS, PROVINCES, type PartyInput } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField, fieldAria } from '@/components/shared/form-field';
import { useCan, useOrg } from '@/components/shared/org-context';
import { SubmitButton } from '@/components/shared/submit-button';
import { applyServerErrors } from '@/lib/forms';
import { createParty, setPartyArchived, updateParty } from '../actions';

export function PartyForm({
  kind,
  partyId,
  defaults,
  archived,
}: {
  kind: 'customers' | 'suppliers';
  partyId?: string;
  defaults?: Partial<PartyInput>;
  archived?: boolean;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const canEdit = useCan('parties.write');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [archiving, startArchive] = React.useTransition();
  const form = useForm<PartyInput>({
    resolver: zodResolver(partySchema) as unknown as Resolver<PartyInput>,
    defaultValues: {
      organizationId: org.id,
      code: '',
      name: '',
      legalName: '',
      isCustomer: kind === 'customers',
      isSupplier: kind === 'suppliers',
      taxStatus: 'unregistered',
      ntn: '',
      strn: '',
      cnic: '',
      contactPerson: '',
      phone: '',
      email: '',
      city: '',
      province: '',
      addressLine: '',
      creditLimit: '',
      paymentTermsDays: 0,
      openingBalance: '0',
      openingBalanceDirection: kind === 'customers' ? 'receivable' : 'payable',
      openingBalanceDate: '',
      notes: '',
      ...defaults,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const e = (k: keyof PartyInput) => errors[k]?.message;
  const registered = form.watch('taxStatus') === 'registered';

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const res = partyId ? await updateParty({ ...values, id: partyId }) : await createParty(values);
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) setFormError(res.error.message);
      return;
    }
    toast.success('Saved');
    if (partyId) {
      form.reset(values);
      router.refresh();
    } else {
      router.push(`/${org.slug}/${kind}/${res.data.id}`);
    }
  });

  const toggleArchive = () => {
    if (!partyId) return;
    startArchive(async () => {
      const res = await setPartyArchived({
        organizationId: org.id,
        id: partyId,
        archived: !archived,
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(archived ? 'Restored' : 'Archived');
      router.refresh();
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <fieldset disabled={!canEdit} className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Business</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="name"
                label="Name"
                required
                className="sm:col-span-2"
                error={e('name')}
              >
                <Input
                  autoFocus={!partyId}
                  {...fieldAria('name', e('name'))}
                  {...form.register('name')}
                />
              </FormField>
              <FormField id="code" label="Code" error={e('code')}>
                <Input
                  className="font-mono"
                  {...fieldAria('code', e('code'))}
                  {...form.register('code')}
                  placeholder="C-001"
                />
              </FormField>
            </div>
            <FormField id="legalName" label="Legal name" error={e('legalName')}>
              <Input {...fieldAria('legalName', e('legalName'))} {...form.register('legalName')} />
            </FormField>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  {...form.register('isCustomer')}
                />{' '}
                Customer
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  {...form.register('isSupplier')}
                />{' '}
                Supplier
              </label>
              {errors.isCustomer?.message && (
                <span role="alert" className="text-xs text-destructive">
                  {errors.isCustomer.message}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tax registration</CardTitle>
            <CardDescription>
              Further tax applies to sales to unregistered buyers (configured in Phase 3 tax rules).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-4">
            <FormField id="taxStatus" label="Status" error={e('taxStatus')}>
              <NativeSelect id="taxStatus" {...form.register('taxStatus')}>
                <option value="unregistered">Unregistered</option>
                <option value="registered">Registered</option>
              </NativeSelect>
            </FormField>
            <FormField id="ntn" label="NTN" required={registered} error={e('ntn')}>
              <Input
                {...fieldAria('ntn', e('ntn'))}
                {...form.register('ntn')}
                placeholder="1234567-8"
              />
            </FormField>
            <FormField id="strn" label="STRN" error={e('strn')}>
              <Input {...fieldAria('strn', e('strn'))} {...form.register('strn')} />
            </FormField>
            <FormField id="cnic" label="CNIC" error={e('cnic')}>
              <Input
                {...fieldAria('cnic', e('cnic'))}
                {...form.register('cnic')}
                placeholder="12345-1234567-1"
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <FormField id="contactPerson" label="Contact person" error={e('contactPerson')}>
              <Input
                {...fieldAria('contactPerson', e('contactPerson'))}
                {...form.register('contactPerson')}
              />
            </FormField>
            <FormField id="phone" label="Phone" error={e('phone')}>
              <Input type="tel" {...fieldAria('phone', e('phone'))} {...form.register('phone')} />
            </FormField>
            <FormField id="email" label="Email" error={e('email')}>
              <Input type="email" {...fieldAria('email', e('email'))} {...form.register('email')} />
            </FormField>
            <FormField
              id="addressLine"
              label="Address"
              className="sm:col-span-2"
              error={e('addressLine')}
            >
              <Input
                {...fieldAria('addressLine', e('addressLine'))}
                {...form.register('addressLine')}
              />
            </FormField>
            <FormField id="city" label="City" error={e('city')}>
              <Input {...fieldAria('city', e('city'))} {...form.register('city')} />
            </FormField>
            <FormField
              id="province"
              label="Province"
              hint="Needed for FBR e-invoicing"
              error={e('province')}
            >
              <NativeSelect
                {...fieldAria('province', e('province'))}
                {...form.register('province')}
              >
                <option value="">—</option>
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {PROVINCE_LABELS[p]}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Credit & opening balance</CardTitle>
            <CardDescription>
              The opening balance is the amount outstanding before you started using this system.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-5">
            <FormField id="creditLimit" label="Credit limit" error={e('creditLimit')}>
              <Input
                inputMode="decimal"
                {...fieldAria('creditLimit', e('creditLimit'))}
                {...form.register('creditLimit')}
              />
            </FormField>
            <FormField
              id="paymentTermsDays"
              label="Payment terms (days)"
              hint="Due date = invoice date + days"
              error={e('paymentTermsDays')}
            >
              <Input
                inputMode="numeric"
                {...fieldAria('paymentTermsDays', e('paymentTermsDays'))}
                {...form.register('paymentTermsDays')}
              />
            </FormField>
            <FormField id="openingBalance" label="Opening balance" error={e('openingBalance')}>
              <Input
                inputMode="decimal"
                {...fieldAria('openingBalance', e('openingBalance'))}
                {...form.register('openingBalance')}
              />
            </FormField>
            <FormField
              id="openingBalanceDirection"
              label="Type"
              error={e('openingBalanceDirection')}
            >
              <NativeSelect
                id="openingBalanceDirection"
                {...form.register('openingBalanceDirection')}
              >
                <option value="receivable">They owe us (receivable)</option>
                <option value="payable">We owe them (payable)</option>
              </NativeSelect>
            </FormField>
            <FormField id="openingBalanceDate" label="As of date" error={e('openingBalanceDate')}>
              <Input
                type="date"
                {...fieldAria('openingBalanceDate', e('openingBalanceDate'))}
                {...form.register('openingBalanceDate')}
              />
            </FormField>
            <FormField id="notes" label="Notes" className="sm:col-span-5" error={e('notes')}>
              <Textarea rows={2} {...fieldAria('notes', e('notes'))} {...form.register('notes')} />
            </FormField>
          </CardContent>
        </Card>
      </fieldset>
      {canEdit && (
        <div className="flex justify-between gap-2">
          {partyId ? (
            <Button type="button" variant="outline" onClick={toggleArchive} disabled={archiving}>
              {archived ? (
                <>
                  <ArchiveRestore /> Restore
                </>
              ) : (
                <>
                  <Archive /> Archive
                </>
              )}
            </Button>
          ) : (
            <span />
          )}
          <SubmitButton pending={isSubmitting} disabled={!!partyId && !isDirty}>
            {partyId ? 'Save changes' : 'Create'}
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
