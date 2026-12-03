'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import type { DocumentSettings } from '../document-settings';
import { saveDocumentSettings } from '../document-settings-actions';

const FIELDS: { key: keyof DocumentSettings; label: string; hint: string; rows: number }[] = [
  {
    key: 'saleTerms',
    label: 'Sales invoice terms',
    hint: 'Pre-filled on new sales invoices; editable per invoice.',
    rows: 3,
  },
  {
    key: 'quotationTerms',
    label: 'Quotation terms',
    hint: 'Pre-filled on new quotations (validity, delivery, payment).',
    rows: 3,
  },
  {
    key: 'saleNotes',
    label: 'Sales invoice notes',
    hint: 'Pre-filled notes, e.g. "Goods once sold will not be taken back".',
    rows: 2,
  },
  {
    key: 'bankDetails',
    label: 'Bank details',
    hint: 'Printed on invoices and quotations so customers know where to pay.',
    rows: 3,
  },
  {
    key: 'footer',
    label: 'Footer',
    hint: 'Printed at the bottom of every PDF (address, phone, website).',
    rows: 2,
  },
];

export function DocumentSettingsForm({
  initial,
  canEdit,
}: {
  initial: DocumentSettings;
  canEdit: boolean;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const [v, setV] = React.useState<Record<keyof DocumentSettings, string>>({
    saleTerms: initial.saleTerms ?? '',
    quotationTerms: initial.quotationTerms ?? '',
    saleNotes: initial.saleNotes ?? '',
    footer: initial.footer ?? '',
    bankDetails: initial.bankDetails ?? '',
  });
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [pending, start] = React.useTransition();
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Documents</CardTitle>
        <CardDescription>Defaults for invoices, quotations and their PDFs.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {FIELDS.map((f) => (
          <FormField
            key={f.key}
            id={`ds-${f.key}`}
            label={f.label}
            hint={f.hint}
            error={errors[f.key]?.[0]}
          >
            <Textarea
              id={`ds-${f.key}`}
              rows={f.rows}
              disabled={!canEdit}
              value={v[f.key]}
              onChange={(e) => {
                setV((x) => ({ ...x, [f.key]: e.target.value }));
              }}
            />
          </FormField>
        ))}
        {canEdit && (
          <div>
            <Button
              disabled={pending}
              onClick={() => {
                setErrors({});
                start(async () => {
                  const r = await saveDocumentSettings({ organizationId: org.id, ...v });
                  if (!r.ok) {
                    setErrors(r.error.fieldErrors ?? {});
                    toast.error(r.error.message);
                    return;
                  }
                  toast.success('Document settings saved');
                  router.refresh();
                });
              }}
            >
              Save
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
