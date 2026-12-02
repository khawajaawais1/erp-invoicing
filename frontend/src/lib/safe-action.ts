import 'server-only';
import { env } from '@/lib/env';
import { headers } from 'next/headers';
import type { z } from 'zod';
import {
  appError,
  can,
  err,
  fromPostgresError,
  ok,
  type AppError,
  type Capability,
  type OrgRole,
  type Result,
} from '@erp/shared';
import { errorFields, logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { createClient, type ServerSupabase } from '@/lib/supabase/server';

/** Thrown inside handlers to return a specific AppError (caught by the wrapper). */
export class ActionError extends Error {
  constructor(public readonly appError: AppError) {
    super(appError.message);
  }
}

/** Throw if a supabase-js call returned an error; otherwise return its data (non-null on success). */
export function unwrap<T>(res: {
  data: T | null;
  error: { code?: string; message?: string } | null;
}): T {
  if (res.error) throw new ActionError(fromPostgresError(res.error));
  return res.data as T;
}

interface BaseCtx {
  supabase: ServerSupabase;
}
export interface AuthedCtx extends BaseCtx {
  userId: string;
  email: string;
}
export interface OrgCtx extends AuthedCtx {
  organizationId: string;
  role: OrgRole;
}

interface Options {
  /** Action name for logs. */
  name: string;
  /** Rate limit per client IP: [max requests, window ms]. */
  rateLimit?: [number, number];
}

function zodFieldErrors(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? 'unknown';
}

async function run<T>(name: string, fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    if (e instanceof ActionError) {
      logger.warn('action.rejected', { action: name, code: e.appError.code });
      return err(e.appError);
    }
    // Let Next.js redirect()/notFound() propagate.
    if (
      e &&
      typeof e === 'object' &&
      'digest' in e &&
      typeof e.digest === 'string' &&
      e.digest.startsWith('NEXT_')
    ) {
      throw e;
    }
    logger.error('action.failed', { action: name, ...errorFields(e) });
    return err(appError('INTERNAL', 'Something went wrong. Please try again.'));
  }
}

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ActionError(
      appError('VALIDATION', 'Please fix the highlighted fields.', zodFieldErrors(parsed.error)),
    );
  }
  return parsed.data;
}

async function limit(opts: Options) {
  if (!opts.rateLimit) return;
  const [base, windowMs] = opts.rateLimit;
  // AUTH_RATE_LIMIT_MULTIPLIER (server env) relaxes limits for e2e runs that sign in many
  // times from one IP. Unset in production.
  const max = base * env.AUTH_RATE_LIMIT_MULTIPLIER;
  const res = rateLimit(`${opts.name}:${await clientIp()}`, max, windowMs);
  if (!res.ok) {
    throw new ActionError(
      appError(
        'RATE_LIMITED',
        `Too many attempts. Try again in ${String(Math.ceil(res.retryAfterMs / 1000))}s.`,
      ),
    );
  }
}

/** Public action (no session required) — e.g. sign-in. Always validates input. */
export function publicAction<S extends z.ZodType, T>(
  opts: Options,
  schema: S,
  handler: (input: z.output<S>, ctx: BaseCtx) => Promise<T>,
) {
  return async (input: z.input<S>): Promise<Result<T>> =>
    run(opts.name, async () => {
      await limit(opts);
      const data = parse(schema, input);
      return handler(data, { supabase: await createClient() });
    });
}

/** Requires a valid session; re-validates the JWT with Supabase Auth on every call. */
export function authedAction<S extends z.ZodType, T>(
  opts: Options,
  schema: S,
  handler: (input: z.output<S>, ctx: AuthedCtx) => Promise<T>,
) {
  return async (input: z.input<S>): Promise<Result<T>> =>
    run(opts.name, async () => {
      await limit(opts);
      const supabase = await createClient();
      const { data, error } = await supabase.auth.getUser();
      if (error ?? !data.user)
        throw new ActionError(appError('UNAUTHENTICATED', 'Please sign in again.'));
      const parsed = parse(schema, input);
      return handler(parsed, { supabase, userId: data.user.id, email: data.user.email ?? '' });
    });
}

/**
 * Requires membership of `input.organizationId` and (optionally) a capability.
 * The capability check is UX-level; RLS/RPC checks in Postgres are authoritative.
 */
export function orgAction<S extends z.ZodType<{ organizationId: string }>, T>(
  opts: Options & { capability?: Capability },
  schema: S,
  handler: (input: z.output<S>, ctx: OrgCtx) => Promise<T>,
) {
  return authedAction(opts, schema, async (input, ctx) => {
    const { data: role, error } = await ctx.supabase.rpc('current_org_role', {
      p_org_id: input.organizationId,
    });
    if (error ?? !role)
      throw new ActionError(appError('FORBIDDEN', 'You are not a member of this organization.'));
    if (opts.capability && !can(role, opts.capability)) {
      throw new ActionError(appError('FORBIDDEN', 'Your role does not allow this action.'));
    }
    return handler(input, { ...ctx, organizationId: input.organizationId, role });
  });
}
