/**
 * Who is asking, as far as limits go: an IPv4 address, or the network of an
 * IPv6 one, since one home gets a whole /64 to pick addresses from.
 */
export function visitor(request: Request): string {
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip === null) return 'unknown';
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.split('::');
  const front = head === '' ? [] : head.split(':');
  const back = ip.includes('::') ? (tail === '' ? [] : tail.split(':')) : [];
  const gap = Array<string>(8 - front.length - back.length).fill('0');
  const groups = [...front, ...gap, ...back].map((g) =>
    Number.parseInt(g, 16).toString(16),
  );
  return groups.slice(0, 4).join(':');
}

/** Counts one request against `limiter`; `false` once the visitor has had enough. */
export async function allowed(limiter: RateLimit, request: Request): Promise<boolean> {
  return (await limiter.limit({ key: visitor(request) })).success;
}
