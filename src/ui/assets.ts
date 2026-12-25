export function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = relPath.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedPath}`;
}
