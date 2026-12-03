'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { slugify } from '@erp/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FormField } from '@/components/shared/form-field';
import { adminCreateOrganization } from '../actions';

export function CreateTenantForm({
  plans,
}: {
  plans: { id: string; name: string; is_default: boolean }[];
}) {
  const router = useRouter();
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const slugTouched = React.useRef(false);
  const [email, setEmail] = React.useState('');
  const [planId, setPlanId] = React.useState(plans.find((p) => p.is_default)?.id ?? '');
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [pending, start] = React.useTransition();
  const e = (k: string) => errors[k]?.[0];
  return (
    <form
      className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_10rem_auto]"
      onSubmit={(ev) => {
        ev.preventDefault();
        setErrors({});
        start(async () => {
          const r = await adminCreateOrganization({
            name,
            slug,
            ownerEmail: email,
            ...(planId && { planId }),
          });
          if (!r.ok) {
            setErrors(r.error.fieldErrors ?? {});
            if (!r.error.fieldErrors) toast.error(r.error.message);
            return;
          }
          toast.success(`${name} created. The owner can open it at /${r.data.slug}.`);
          setName('');
          setSlug('');
          setEmail('');
          slugTouched.current = false;
          router.refresh();
        });
      }}
    >
      <FormField id="ct-name" label="Business name" required error={e('name')}>
        <Input
          id="ct-name"
          value={name}
          onChange={(ev) => {
            setName(ev.target.value);
            if (!slugTouched.current) setSlug(slugify(ev.target.value));
          }}
        />
      </FormField>
      <FormField
        id="ct-slug"
        label="Address"
        required
        hint="erp.darsbrothers.com/…"
        error={e('slug')}
      >
        <Input
          id="ct-slug"
          className="font-mono"
          value={slug}
          onChange={(ev) => {
            slugTouched.current = true;
            setSlug(ev.target.value);
          }}
        />
      </FormField>
      <FormField
        id="ct-email"
        label="Owner email"
        required
        hint="Must already have an account"
        error={e('ownerEmail')}
      >
        <Input
          id="ct-email"
          type="email"
          value={email}
          onChange={(ev) => {
            setEmail(ev.target.value);
          }}
        />
      </FormField>
      <FormField id="ct-plan" label="Plan">
        <NativeSelect
          id="ct-plan"
          value={planId}
          onChange={(ev) => {
            setPlanId(ev.target.value);
          }}
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <Button type="submit" className="mt-6" disabled={pending}>
        Create
      </Button>
    </form>
  );
}
