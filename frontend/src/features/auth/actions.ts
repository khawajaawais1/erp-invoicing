'use server';
import { z } from 'zod';
import { appError } from '@erp/shared';
import { env } from '@/lib/env';
import { safeNextPath } from '@/lib/routes';
import { ActionError, authedAction, publicAction } from '@/lib/safe-action';
import {
  forgotPasswordSchema,
  magicLinkSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
} from './schemas';

const AUTH_LIMIT: [number, number] = [20, 60_000]; // 20 attempts / minute / IP (Supabase also limits)
const EMAIL_LIMIT: [number, number] = [3, 60_000]; // 3 emails / minute / IP

/** Optional post-auth destination; sanitised with safeNextPath before use. */
const nextField = z.object({ next: z.string().max(500).optional() });

/**
 * Final destination after the emailed link is verified. Email templates send users to
 * /auth/confirm?token_hash=…&next={{ .RedirectTo }}, which verifies and then redirects here.
 * The URL must match an entry in Supabase Auth → Redirect URLs.
 */
function confirmUrl(next: string) {
  return `${env.NEXT_PUBLIC_SITE_URL}${safeNextPath(next)}`;
}

/** Email + password sign-in. Returns the path to navigate to. */
export const signIn = publicAction(
  { name: 'auth.signIn', rateLimit: AUTH_LIMIT },
  signInSchema.and(nextField),
  async ({ email, password, next }, { supabase }) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === 'email_not_confirmed') {
        throw new ActionError(
          appError('FORBIDDEN', 'Please confirm your email first — check your inbox.'),
        );
      }
      // Generic message: never reveal whether the account exists.
      throw new ActionError(appError('UNAUTHENTICATED', 'Invalid email or password.'));
    }
    return { redirectTo: safeNextPath(next) };
  },
);

/** Create an account. Supabase sends the confirmation email (template → /auth/confirm). */
export const signUp = publicAction(
  { name: 'auth.signUp', rateLimit: EMAIL_LIMIT },
  signUpSchema.and(nextField),
  async ({ email, password, fullName, next }, { supabase }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: confirmUrl(next ?? '/onboarding'),
      },
    });
    if (error) {
      if (error.code === 'weak_password') {
        throw new ActionError(appError('VALIDATION', error.message, { password: [error.message] }));
      }
      throw new ActionError(appError('VALIDATION', error.message));
    }
    // With confirmations on, session is null until the email link is clicked.
    return { needsConfirmation: !data.session, redirectTo: safeNextPath(next ?? '/onboarding') };
  },
);

/** Passwordless sign-in link (existing users only — sign-up goes through /signup). */
export const sendMagicLink = publicAction(
  { name: 'auth.magicLink', rateLimit: EMAIL_LIMIT },
  magicLinkSchema.and(nextField),
  async ({ email, next }, { supabase }) => {
    await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: confirmUrl(next ?? '/') },
    });
    // Always succeed to avoid account enumeration.
    return { sent: true };
  },
);

export const requestPasswordReset = publicAction(
  { name: 'auth.resetRequest', rateLimit: EMAIL_LIMIT },
  forgotPasswordSchema,
  async ({ email }, { supabase }) => {
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: confirmUrl('/reset-password/update'),
    });
    return { sent: true };
  },
);

/** Set a new password (user arrives with a recovery session). */
export const updatePassword = authedAction(
  { name: 'auth.updatePassword', rateLimit: AUTH_LIMIT },
  updatePasswordSchema.and(nextField),
  async ({ password, next }, { supabase }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error)
      throw new ActionError(appError('VALIDATION', error.message, { password: [error.message] }));
    return { redirectTo: safeNextPath(next) };
  },
);

/** Update the signed-in user's display name. */
export const updateProfile = authedAction(
  { name: 'auth.updateProfile' },
  z.object({ fullName: z.string().trim().min(2).max(120) }),
  async ({ fullName }, { supabase, userId }) => {
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName })
      .eq('id', userId);
    if (error) throw new ActionError(appError('INTERNAL', 'Could not update your profile.'));
    return { fullName };
  },
);
