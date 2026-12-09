'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { LABEL_SIZE_KEYS, LABEL_SIZES, type LabelSize, type ReceiptWidth } from '@erp/shared';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import type { DocumentSettings } from '../document-settings';
import { saveDocumentSettings } from '../document-settings-actions';

type TextKey = Exclude<keyof DocumentSettings, 'receiptWidth' | 'labelSize'>;

const FIELDS: { key: TextKey; label: string; hint: string; rows: number }[] = [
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
  const [receiptWidth, setReceiptWidth] = React.useState<ReceiptWidth>(initial.receiptWidth);
  const [labelSize, setLabelSize] = React.useState<LabelSize>(initial.labelSize);
  const [v, setV] = React.useState<Record<TextKey, string>>({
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
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="ds-receipt"
            label="Receipt printer paper"
            hint="Thermal receipt width for “Print receipt”."
          >
            <NativeSelect
              id="ds-receipt"
              disabled={!canEdit}
              value={receiptWidth}
              onChange={(e) => {
                setReceiptWidth(e.target.value as ReceiptWidth);
              }}
            >
              <option value="80">80 mm (standard)</option>
              <option value="58">58 mm (small)</option>
            </NativeSelect>
          </FormField>
          <FormField id="ds-label" label="Sticker size" hint="Label size for “Print stickers”.">
            <NativeSelect
              id="ds-label"
              disabled={!canEdit}
              value={labelSize}
              onChange={(e) => {
                setLabelSize(e.target.value as LabelSize);
              }}
            >
              {LABEL_SIZE_KEYS.map((k) => (
                <option key={k} value={k}>
                  {LABEL_SIZES[k].label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
        {canEdit && (
          <div>
            <Button
              disabled={pending}
              onClick={() => {
                setErrors({});
                start(async () => {
                  const r = await saveDocumentSettings({
                    organizationId: org.id,
                    ...v,
                    receiptWidth,
                    labelSize,
                  });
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
