/**
 * Minimal structured logger. Vercel captures stdout as JSON lines; swap the sink
 * for a log drain later without touching call sites. Never log secrets or PII values.
 */
type Level = 'debug' | 'info' | 'warn' | 'error';

function write(level: Level, msg: string, ctx?: Record<string, unknown>) {
  if (level === 'debug' && process.env.NODE_ENV === 'production') return;
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...ctx });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, ctx?: Record<string, unknown>) => {
    write('debug', msg, ctx);
  },
  info: (msg: string, ctx?: Record<string, unknown>) => {
    write('info', msg, ctx);
  },
  warn: (msg: string, ctx?: Record<string, unknown>) => {
    write('warn', msg, ctx);
  },
  error: (msg: string, ctx?: Record<string, unknown>) => {
    write('error', msg, ctx);
  },
};

/** Normalise an unknown thrown value into loggable fields. */
export function errorFields(e: unknown): Record<string, unknown> {
  if (e instanceof Error) return { error: e.message, stack: e.stack };
  if (e && typeof e === 'object') return { error: JSON.stringify(e) };
  return { error: String(e) };
}
