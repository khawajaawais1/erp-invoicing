'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Download, FileText, Landmark, Mail, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { FBR_SCENARIOS } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { sendInvoiceEmail, submitInvoiceToFbr } from '../send-actions';

export function ShareActions({
  id,
  isDraft,
  canSend,
  defaultTo,
  defaultSubject,
  fbr,
}: {
  id: string;
  isDraft: boolean;
  canSend: boolean;
  defaultTo: string;
  defaultSubject: string;
  /** Present when this document can be reported to FBR (posted sale/credit note, enabled, not yet accepted). */
  fbr?: { environment: 'sandbox' | 'production'; defaultScenario: string | null };
}) {
  const { org } = useOrg();
  const router = useRouter();
  const [dlg, setDlg] = React.useState<null | 'email' | 'fbr'>(null);
  const [to, setTo] = React.useState(defaultTo);
  const [cc, setCc] = React.useState('');
  const [subject, setSubject] = React.useState(defaultSubject);
  const [message, setMessage] = React.useState('');
  const [scenario, setScenario] = React.useState(fbr?.defaultScenario ?? 'SN001');
  const [error, setError] = React.useState<string | null>(null);
  const [issues, setIssues] = React.useState<string[]>([]);
  const [pending, start] = React.useTransition();
  const pdf = `/api/invoices/${id}/pdf?org=${org.id}`;

  const runFbr = (action: 'validate' | 'post') => {
    setError(null);
    setIssues([]);
    start(async () => {
      const r = await submitInvoiceToFbr({
        organizationId: org.id,
        id,
        action,
        ...(fbr?.environment === 'sandbox' && { scenarioId: scenario }),
      });
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      const o = r.data;
      if (o.kind === 'problems') {
        setIssues(o.problems);
        return;
      }
      if (o.status === 'accepted') {
        toast.success(`Accepted by FBR: ${o.fbrInvoiceNumber ?? ''}`);
        setDlg(null);
        router.refresh();
      } else if (o.status === 'valid') {
        toast.success('FBR validation passed. You can submit it now.');
      } else {
        setIssues(o.errors);
        router.refresh();
      }
    });
  };

  return (
    <>
      <Button variant="outline" asChild>
        <a href={pdf} target="_blank" rel="noopener">
          <FileText /> PDF
        </a>
      </Button>
      <Button variant="outline" size="icon" asChild aria-label="Download PDF">
        <a href={`${pdf}&download=1`}>
          <Download />
        </a>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            <Printer /> Print <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Print as</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href={pdf} target="_blank" rel="noopener">
              A4 invoice
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`${pdf}&format=receipt`} target="_blank" rel="noopener">
              Receipt (thermal printer)
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href={`${pdf}&format=stickers`} target="_blank" rel="noopener">
              Price stickers: one per item
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`${pdf}&format=stickers&per=unit`} target="_blank" rel="noopener">
              Price stickers: one per unit sold
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {canSend && !isDraft && (
        <Button
          variant="outline"
          onClick={() => {
            setError(null);
            setDlg('email');
          }}
        >
          <Mail /> Email
        </Button>
      )}
      {fbr && (
        <Button
          variant="outline"
          onClick={() => {
            setError(null);
            setIssues([]);
            setDlg('fbr');
          }}
        >
          <Landmark /> Submit to FBR
        </Button>
      )}

      <Dialog
        open={dlg === 'email'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Email this document</DialogTitle>
            <DialogDescription>
              The PDF is attached. Replies go to your organization&apos;s email address.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <FormField id="em-to" label="To" required hint="Separate several addresses with commas">
              <Input
                id="em-to"
                type="text"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                }}
              />
            </FormField>
            <FormField id="em-cc" label="Cc">
              <Input
                id="em-cc"
                type="text"
                value={cc}
                onChange={(e) => {
                  setCc(e.target.value);
                }}
              />
            </FormField>
            <FormField id="em-subject" label="Subject" required>
              <Input
                id="em-subject"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                }}
              />
            </FormField>
            <FormField id="em-msg" label="Message">
              <Textarea
                id="em-msg"
                rows={4}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                }}
              />
            </FormField>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setDlg(null);
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={pending || !to.trim()}
              onClick={() => {
                setError(null);
                start(async () => {
                  const r = await sendInvoiceEmail({
                    organizationId: org.id,
                    id,
                    to,
                    cc,
                    subject,
                    message,
                  });
                  if (!r.ok) {
                    const fe = r.error.fieldErrors;
                    setError(
                      fe ? (Object.values(fe).flat()[0] ?? r.error.message) : r.error.message,
                    );
                    return;
                  }
                  toast.success('Email sent');
                  setDlg(null);
                  router.refresh();
                });
              }}
            >
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dlg === 'fbr'}
        onOpenChange={(o) => {
          if (!o) setDlg(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Submit to FBR Digital Invoicing</DialogTitle>
            <DialogDescription>
              {fbr?.environment === 'sandbox'
                ? 'Sandbox: for testing only. The FBR number it returns is not valid on a real tax invoice.'
                : 'Production: once accepted, the FBR invoice number is permanent and printed on the invoice.'}
            </DialogDescription>
          </DialogHeader>
          {fbr?.environment === 'sandbox' && (
            <FormField id="fbr-scenario" label="Sandbox scenario">
              <NativeSelect
                id="fbr-scenario"
                value={scenario}
                onChange={(e) => {
                  setScenario(e.target.value);
                }}
              >
                {FBR_SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
          {issues.length > 0 && (
            <Alert variant="destructive">
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </Alert>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                runFbr('validate');
              }}
            >
              Validate only
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                runFbr('post');
              }}
            >
              {pending ? 'Contacting FBR…' : 'Submit'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
