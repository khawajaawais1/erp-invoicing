'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { FormField, fieldAria } from '@/components/shared/form-field';
import { SubmitButton } from '@/components/shared/submit-button';
import { applyServerErrors } from '@/lib/forms';
import { requestPasswordReset, sendMagicLink, signIn, signUp, updatePassword } from '../actions';
import {
  forgotPasswordSchema,
  magicLinkSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  type ForgotPasswordInput,
  type MagicLinkInput,
  type SignInInput,
  type SignUpInput,
  type UpdatePasswordInput,
} from '../schemas';

function useNext() {
  return useSearchParams().get('next') ?? undefined;
}

export function SignInForm() {
  const router = useRouter();
  const next = useNext();
  const [formError, setFormError] = React.useState<string | null>(null);
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const res = await signIn({ ...values, next });
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) setFormError(res.error.message);
      return;
    }
    router.replace(res.data.redirectTo);
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <FormField id="email" label="Email" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          autoFocus
          {...fieldAria('email', errors.email?.message)}
          {...form.register('email')}
        />
      </FormField>
      <FormField id="password" label="Password" error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="current-password"
          {...fieldAria('password', errors.password?.message)}
          {...form.register('password')}
        />
      </FormField>
      <div className="flex justify-end text-sm">
        <Link
          href="/forgot-password"
          className="text-muted-foreground underline-offset-4 hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <SubmitButton pending={isSubmitting}>Sign in</SubmitButton>
    </form>
  );
}

export function SignUpForm() {
  const router = useRouter();
  const next = useNext();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const res = await signUp({ ...values, next });
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) setFormError(res.error.message);
      return;
    }
    if (res.data.needsConfirmation) {
      setSentTo(values.email);
      return;
    }
    router.replace(res.data.redirectTo);
    router.refresh();
  });

  if (sentTo) {
    return (
      <Alert variant="success">
        <MailCheck />
        <div>
          We sent a confirmation link to <strong>{sentTo}</strong>. Open it to activate your
          account.
        </div>
      </Alert>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <FormField id="fullName" label="Full name" error={errors.fullName?.message}>
        <Input
          autoComplete="name"
          autoFocus
          {...fieldAria('fullName', errors.fullName?.message)}
          {...form.register('fullName')}
        />
      </FormField>
      <FormField id="email" label="Work email" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          {...fieldAria('email', errors.email?.message)}
          {...form.register('email')}
        />
      </FormField>
      <FormField
        id="password"
        label="Password"
        hint="At least 10 characters with a letter and a number."
        error={errors.password?.message}
      >
        <Input
          type="password"
          autoComplete="new-password"
          {...fieldAria('password', errors.password?.message)}
          {...form.register('password')}
        />
      </FormField>
      <FormField
        id="confirmPassword"
        label="Confirm password"
        error={errors.confirmPassword?.message}
      >
        <Input
          type="password"
          autoComplete="new-password"
          {...fieldAria('confirmPassword', errors.confirmPassword?.message)}
          {...form.register('confirmPassword')}
        />
      </FormField>
      <SubmitButton pending={isSubmitting}>Create account</SubmitButton>
    </form>
  );
}

export function MagicLinkForm() {
  const next = useNext();
  const [sent, setSent] = React.useState(false);
  const form = useForm<MagicLinkInput>({
    resolver: zodResolver(magicLinkSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await sendMagicLink({ ...values, next });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setSent(true);
  });

  if (sent) {
    return (
      <Alert variant="success">
        <MailCheck />
        <div>If an account exists for that email, a sign-in link is on its way.</div>
      </Alert>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="email" label="Email" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          autoFocus
          {...fieldAria('email', errors.email?.message)}
          {...form.register('email')}
        />
      </FormField>
      <SubmitButton pending={isSubmitting}>Email me a sign-in link</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = React.useState(false);
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await requestPasswordReset(values);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setSent(true);
  });

  if (sent) {
    return (
      <Alert variant="success">
        <MailCheck />
        <div>If an account exists for that email, we sent a password reset link.</div>
      </Alert>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="email" label="Email" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          autoFocus
          {...fieldAria('email', errors.email?.message)}
          {...form.register('email')}
        />
      </FormField>
      <SubmitButton pending={isSubmitting}>Send reset link</SubmitButton>
    </form>
  );
}

export function UpdatePasswordForm() {
  const router = useRouter();
  const next = useNext();
  const [done, setDone] = React.useState(false);
  const form = useForm<UpdatePasswordInput>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await updatePassword({ ...values, next });
    if (!res.ok) {
      if (!applyServerErrors(form.setError, res.error)) toast.error(res.error.message);
      return;
    }
    setDone(true);
    setTimeout(() => {
      router.replace(res.data.redirectTo);
    }, 1200);
  });

  if (done) {
    return (
      <Alert variant="success">
        <CheckCircle2 />
        <div>Password updated. Redirecting…</div>
      </Alert>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField
        id="password"
        label="New password"
        hint="At least 10 characters with a letter and a number."
        error={errors.password?.message}
      >
        <Input
          type="password"
          autoComplete="new-password"
          autoFocus
          {...fieldAria('password', errors.password?.message)}
          {...form.register('password')}
        />
      </FormField>
      <FormField
        id="confirmPassword"
        label="Confirm new password"
        error={errors.confirmPassword?.message}
      >
        <Input
          type="password"
          autoComplete="new-password"
          {...fieldAria('confirmPassword', errors.confirmPassword?.message)}
          {...form.register('confirmPassword')}
        />
      </FormField>
      <SubmitButton pending={isSubmitting}>Update password</SubmitButton>
    </form>
  );
}
