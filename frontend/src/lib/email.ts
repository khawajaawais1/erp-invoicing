import 'server-only';
import { env } from '@/lib/env';

export interface OutgoingEmail {
  to: string[];
  cc?: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer }[];
}

export type SendResult = { ok: true; id: string } | { ok: false; error: string };

export const emailConfigured = () => !!env.RESEND_API_KEY && !!env.EMAIL_FROM;

/** Sends through Resend's HTTP API (free tier). Server-only; the key never reaches the browser. */
export async function sendEmail(m: OutgoingEmail): Promise<SendResult> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return {
      ok: false,
      error:
        'Email is not set up yet: add RESEND_API_KEY and EMAIL_FROM to the server environment.',
    };
  }
  try {
    const res = await fetch(`${env.RESEND_API_URL ?? 'https://api.resend.com'}/emails`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: m.to,
        ...(m.cc?.length && { cc: m.cc }),
        ...(m.replyTo && { reply_to: m.replyTo }),
        subject: m.subject,
        text: m.text,
        html: m.html,
        ...(m.attachments?.length && {
          attachments: m.attachments.map((a) => ({
            filename: a.filename,
            content: a.content.toString('base64'),
          })),
        }),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id)
      return { ok: false, error: body.message ?? `Email provider error (${String(res.status)})` };
    return { ok: true, id: body.id };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Could not reach the email provider',
    };
  }
}

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
