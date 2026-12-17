'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { FBR_SCENARIOS } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField } from '@/components/shared/form-field';
import { useOrg } from '@/components/shared/org-context';
import { saveEinvoiceSettings, setEinvoiceToken } from './actions';
import { OutgoingIpCard } from './outgoing-ip-card';

type Env = 'sandbox' | 'production';

export function EinvoiceSettingsForm({
  initial,
  tokens,
}: {
  initial: { enabled: boolean; environment: Env; defaultScenario: string };
  tokens: Partial<Record<Env, string>>;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const [enabled, setEnabled] = React.useState(initial.enabled);
  const [environment, setEnvironment] = React.useState<Env>(initial.environment);
  const [scenario, setScenario] = React.useState(initial.defaultScenario);
  const [token, setToken] = React.useState<Record<Env, string>>({ sandbox: '', production: '' });
  const [pending, start] = React.useTransition();

  const save = () => {
    start(async () => {
      const r = await saveEinvoiceSettings({
        organizationId: org.id,
        enabled,
        environment,
        defaultScenario: scenario,
      });
      if (!r.ok) {
        toast.error(r.error.message);
        return;
      }
      toast.success('FBR settings saved');
      router.refresh();
    });
  };
  const saveToken = (env: Env, value: string) => {
    start(async () => {
      const r = await setEinvoiceToken({ organizationId: org.id, environment: env, token: value });
      if (!r.ok) {
        toast.error(r.error.fieldErrors?.token?.[0] ?? r.error.message);
        return;
      }
      toast.success(value ? 'Token saved' : 'Token removed');
      setToken((t) => ({ ...t, [env]: '' }));
      router.refresh();
    });
  };

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Reporting</CardTitle>
          <CardDescription>
            Posted sales invoices and credit notes can be submitted to FBR from the document page.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={enabled}
              onChange={(e) => {
                setEnabled(e.target.checked);
              }}
            />
            Enable FBR Digital Invoicing
          </label>
          <FormField id="fbr-env" label="Environment">
            <NativeSelect
              id="fbr-env"
              value={environment}
              onChange={(e) => {
                setEnvironment(e.target.value as Env);
              }}
            >
              <option value="sandbox">Sandbox (testing)</option>
              <option value="production">Production (live)</option>
            </NativeSelect>
          </FormField>
          <FormField id="fbr-scn" label="Default sandbox scenario">
            <NativeSelect
              id="fbr-scn"
              value={scenario}
              disabled={environment !== 'sandbox'}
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
          <div className="flex items-end">
            <Button disabled={pending} onClick={save}>
              Save
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security tokens</CardTitle>
          <CardDescription>
            Issued by PRAL in the IRIS Digital Invoicing portal. Tokens are stored where only the
            server can read them; nobody, including you, can view a saved token again.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {(['sandbox', 'production'] as const).map((env) => (
            <div key={env} className="grid items-end gap-3 sm:grid-cols-[1fr_auto_auto]">
              <FormField
                id={`tok-${env}`}
                label={env === 'sandbox' ? 'Sandbox token' : 'Production token'}
                hint={
                  tokens[env] ? `Saved (ends ${(tokens[env] ?? '').replace('…', '')})` : 'Not set'
                }
              >
                <Input
                  id={`tok-${env}`}
                  type="password"
                  autoComplete="off"
                  placeholder={tokens[env] ? 'Enter a new token to replace it' : 'Paste the token'}
                  value={token[env]}
                  onChange={(e) => {
                    setToken((t) => ({ ...t, [env]: e.target.value }));
                  }}
                />
              </FormField>
              <Button
                variant="outline"
                disabled={pending || !token[env].trim()}
                onClick={() => {
                  saveToken(env, token[env]);
                }}
              >
                Save token
              </Button>
              {tokens[env] && (
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    saveToken(env, '');
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
      <OutgoingIpCard />
    </div>
  );
}
