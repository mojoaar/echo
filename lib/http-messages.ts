export function rateLimitMessage(retryAfter: string | null): string {
  const seconds = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(seconds) && seconds > 0) {
    return `Rate limited. Try again in ${Math.ceil(seconds)}s.`;
  }
  return 'Rate limited. Try again shortly.';
}
