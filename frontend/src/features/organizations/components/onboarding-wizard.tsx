'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { toast } from 'sonner';
import { slugify } from '@erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { SubmitButton } from '@/components/shared/submit-button';
import { applyServerErrors } from '@/lib/forms';
import { cn } from '@/lib/utils';
import { createOrganization, uploadLogo } from '../actions';
import { ONBOARDING_STEPS, onboardingSchema } from '../schemas';
import {
  BusinessFields,
  PreferenceFields,
  TaxAddressFields,
  type OrgFieldValues,
} from './org-fields';
import { LogoPicker } from './logo-picker';

const DESCRIPTIONS = [
  'What is your business called?',
  'Registration numbers and address printed on invoices.',
  'Currency, formats, fiscal year and default tax rates.',
  'Optional: add your logo for invoices and the app.',
];

export function OnboardingWizard() {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [logo, setLogo] = React.useState<File | null>(null);
  const [logoError, setLogoError] = React.useState<string>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const slugTouched = React.useRef(false);

  const form = useForm<OrgFieldValues>({
    resolver: zodResolver(onboardingSchema) as unknown as Resolver<OrgFieldValues>,
    mode: 'onTouched',
    defaultValues: {
      name: '',
      slug: '',
      legalName: '',
      ntn: '',
      strn: '',
      address: {
        line1: '',
        line2: '',
        city: '',
        province: '',
        postalCode: '',
        country: 'PK',
        phone: '',
        email: '',
      },
      currencyCode: 'PKR',
      locale: 'en-PK',
      timezone: 'Asia/Karachi',
      fiscalYearStartMonth: 7,
      invoicePrefix: 'INV',
      defaultSalesTaxRate: '18',
      defaultFurtherTaxRate: '4',
    },
  });
  const { errors, isSubmitting } = form.formState;

  // Derive the slug from the name until the user edits it.
  const name = form.watch('name');
  React.useEffect(() => {
    if (!slugTouched.current) form.setValue('slug', slugify(name));
  }, [name, form]);
  const slugReg = form.register('slug', {
    onChange: () => {
      slugTouched.current = true;
    },
  });
  const register = ((n: Parameters<typeof form.register>[0]) =>
    n === 'slug' ? slugReg : form.register(n)) as typeof form.register;

  const last = step === ONBOARDING_STEPS.length - 1;

  async function next() {
    const fields = ONBOARDING_STEPS[step]?.fields ?? [];
    const valid = await form.trigger([...fields]);
    if (valid) setStep((s) => s + 1);
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const res = await createOrganization(values as Parameters<typeof createOrganization>[0]);
    if (!res.ok) {
      if (applyServerErrors(form.setError, res.error)) {
        const firstBad = ONBOARDING_STEPS.findIndex((s) =>
          (s.fields as readonly string[]).some((f) =>
            Object.keys(res.error.fieldErrors ?? {}).some((k) => k.startsWith(f)),
          ),
        );
        if (firstBad >= 0) setStep(firstBad);
      } else setFormError(res.error.message);
      return;
    }
    if (logo) {
      const fd = new FormData();
      fd.set('organizationId', res.data.id);
      fd.set('file', logo);
      const up = await uploadLogo(fd);
      if (!up.ok)
        toast.warning(`Organization created, but the logo upload failed: ${up.error.message}`);
    }
    toast.success('Your organization is ready');
    router.replace(`/${res.data.slug}`);
    router.refresh();
  });

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <ol className="mb-4 flex items-center gap-2" aria-label="Progress">
          {ONBOARDING_STEPS.map((s, i) => (
            <li key={s.key} className="flex flex-1 items-center gap-2">
              <span
                aria-current={i === step ? 'step' : undefined}
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium',
                  i < step && 'border-primary bg-primary text-primary-foreground',
                  i === step && 'border-primary text-primary',
                )}
              >
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span
                className={cn(
                  'hidden text-sm sm:inline',
                  i === step ? 'font-medium' : 'text-muted-foreground',
                )}
              >
                {s.title}
              </span>
              {i < ONBOARDING_STEPS.length - 1 && (
                <span className="h-px flex-1 bg-border" aria-hidden />
              )}
            </li>
          ))}
        </ol>
        <CardTitle>{ONBOARDING_STEPS[step]?.title}</CardTitle>
        <CardDescription>{DESCRIPTIONS[step]}</CardDescription>
      </CardHeader>
      <form
        onSubmit={(e) => {
          if (!last) {
            e.preventDefault();
            void next();
          } else void onSubmit(e);
        }}
        noValidate
      >
        <CardContent className="grid gap-4">
          {formError && <Alert variant="destructive">{formError}</Alert>}
          <div hidden={step !== 0}>
            <BusinessFields register={register} errors={errors} showSlug />
          </div>
          <div hidden={step !== 1}>
            <TaxAddressFields register={register} errors={errors} />
          </div>
          <div hidden={step !== 2}>
            <PreferenceFields register={register} errors={errors} showTaxDefaults />
          </div>
          <div hidden={step !== 3} className="grid gap-2">
            <LogoPicker
              value={logo}
              onChange={(f, e) => {
                setLogo(f);
                setLogoError(e);
              }}
            />
            {logoError && (
              <p role="alert" className="text-xs text-destructive">
                {logoError}
              </p>
            )}
          </div>
        </CardContent>
        <CardFooter className="mt-6 justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStep((s) => s - 1);
            }}
            disabled={step === 0 || isSubmitting}
          >
            <ArrowLeft /> Back
          </Button>
          {last ? (
            <SubmitButton pending={isSubmitting}>Create organization</SubmitButton>
          ) : (
            <Button type="submit">
              Next <ArrowRight />
            </Button>
          )}
        </CardFooter>
      </form>
    </Card>
  );
}
