'use client';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useOrg } from '@/components/shared/org-context';
import { checkFbrOutgoingIp } from './actions';

/** Shows the IP FBR sees, to compare with the addresses whitelisted with PRAL. */
export function OutgoingIpCard() {
  const { org } = useOrg();
  const [res, setRes] = React.useState<{ ip: string; staticIp: boolean } | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle>IP whitelisting</CardTitle>
        <CardDescription>
          PRAL only accepts calls from the IP addresses you register in the IRIS Digital Invoicing
          portal. Check which address FBR sees from this server.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              setErr(null);
              start(async () => {
                const r = await checkFbrOutgoingIp({ organizationId: org.id });
                if (r.ok) setRes(r.data);
                else setErr(r.error.message);
              });
            }}
          >
            {pending ? 'Checking…' : 'Check outgoing IP'}
          </Button>
        </div>
        {res && (
          <p className="text-sm" role="status">
            FBR sees <span className="font-mono font-semibold">{res.ip}</span>.{' '}
            {res.staticIp
              ? 'This goes through the static-IP service, so it should be one of the IPs registered with PRAL.'
              : 'No static-IP service is set up, so this address can change; FBR calls may be refused.'}
          </p>
        )}
        {err && (
          <p className="text-sm text-destructive" role="alert">
            {err}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
