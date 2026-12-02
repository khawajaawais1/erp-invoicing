'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { appError, can, INVOICE_CAPABILITY, INVOICE_KIND_LABELS } from '@erp/shared';
import { emailConfigured, escapeHtml, sendEmail } from '@/lib/email';
import { submitToFbr } from '@/lib/einvoice/fbr';
import { rateLimit } from '@/lib/rate-limit';
import { ActionError, orgAction } from '@/lib/safe-action';
import { emailInvoiceSchema } from './email-schema';
import { loadInvoicePrintData } from './pdf/data';
import { pdfFileName, renderInvoicePdf } from './pdf/render';

export const sendInvoiceEmail = orgAction(
  { name: 'invoices.email' },
  emailInvoiceSchema,
  async (d, { supabase, role, userId }) => {
    if (!emailConfigured()) {
      throw new ActionError(
        appError(
          'VALIDATION',
          'Email is not set up on the server yet (RESEND_API_KEY and EMAIL_FROM).',
        ),
      );
    }
    if (!rateLimit(`email:${userId}`, 30, 60 * 60 * 1000).ok)
      throw new ActionError(appError('RATE_LIMITED', 'Too many emails sent. Try again later.'));

    const data = await loadInvoicePrintData(d.organizationId, d.id);
    if (!data) throw new ActionError(appError('NOT_FOUND', 'Document not found'));
    if (!can(role, INVOICE_CAPABILITY[data.invoice.kind]))
      throw new ActionError(appError('FORBIDDEN', 'Your role cannot send this document.'));
    if (data.invoice.status === 'draft')
      throw new ActionError(appError('VALIDATION', 'Post the document before emailing it.'));

    const pdf = await renderInvoicePdf(data);
    const label = INVOICE_KIND_LABELS[data.invoice.kind];
    const text = `${d.message ? `${d.message}\n\n` : ''}${label} ${data.invoice.number ?? ''} for ${data.org.currency} ${data.invoice.grandTotal.toFixed(2)} is attached.\n\n${data.org.legalName || data.org.name}`;
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">${
      d.message ? `<p>${escapeHtml(d.message).replace(/\n/g, '<br>')}</p>` : ''
    }<p>${escapeHtml(label)} <b>${escapeHtml(data.invoice.number ?? '')}</b> for <b>${escapeHtml(data.org.currency)} ${data.invoice.grandTotal.toFixed(2)}</b> is attached as a PDF.</p><p>${escapeHtml(data.org.legalName || data.org.name)}</p></div>`;

    const res = await sendEmail({
      to: d.to,
      cc: d.cc ?? [],
      ...(data.org.email && { replyTo: data.org.email }),
      subject: d.subject,
      text,
      html,
      attachments: [{ filename: pdfFileName(data), content: pdf }],
    });
    await supabase.rpc('record_invoice_email', {
      p_invoice_id: d.id,
      p_to: d.to,
      p_cc: d.cc ?? [],
      p_subject: d.subject,
      p_status: res.ok ? 'sent' : 'failed',
      p_provider_id: res.ok ? res.id : '',
      p_error: res.ok ? '' : res.error,
    });
    if (!res.ok) throw new ActionError(appError('INTERNAL', res.error));
    revalidatePath('/[orgSlug]/sales', 'layout');
    return { ok: true as const };
  },
);

export const submitInvoiceToFbr = orgAction(
  { name: 'invoices.fbr', capability: 'sales.write' },
  z.object({
    organizationId: z.uuid(),
    id: z.uuid(),
    action: z.enum(['validate', 'post']),
    scenarioId: z
      .string()
      .regex(/^SN[0-9]{3}$/)
      .optional(),
  }),
  async (d, { supabase, userId }) => {
    if (!rateLimit(`fbr:${userId}`, 60, 60 * 1000).ok)
      throw new ActionError(appError('RATE_LIMITED', 'Too many FBR requests. Wait a minute.'));
    const r = await submitToFbr({
      supabase,
      userId,
      organizationId: d.organizationId,
      invoiceId: d.id,
      action: d.action,
      scenarioId: d.scenarioId ?? null,
    });
    revalidatePath('/[orgSlug]/sales', 'layout');
    if (r.kind === 'error') throw new ActionError(appError('VALIDATION', r.message));
    return r;
  },
);
