import { mkdir, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export type MaterializedAsset = {
  originalUrl: string;
  localPath: string;
  filename: string;
  mimeType: string;
  success: boolean;
};

const CACHE_DIR = join(process.cwd(), 'modules', 'rpd-production', 'output', 'assets');
const MAX_ASSET_BYTES = 15 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b, c] = address.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 0 || b === 168)) return false;
    if (a === 192 && b === 0 && c === 2) return false;
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    // Only global-unicast 2000::/3 is eligible. This excludes loopback,
    // unique-local, link-local, multicast, unspecified and IPv4-mapped forms.
    if (!/^[23]/.test(normalized)) return false;
    if (normalized.startsWith('2001:db8:')) return false;
    return true;
  }
  return false;
}

async function assertPublicHost(hostname: string): Promise<void> {
  const addresses = isIP(hostname)
    ? [hostname]
    : (await lookup(hostname, { all: true, verbatim: true })).map((entry) => entry.address);
  if (!addresses.length || addresses.some((address) => !isPublicAddress(address))) {
    throw new Error('Asset host resolves to a non-public network address');
  }
}

async function fetchPublicImage(source: URL): Promise<{ buffer: Buffer; mimeType: string }> {
  let current = source;
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    if (current.protocol !== 'https:') throw new Error('Only HTTPS image URLs are supported');
    await assertPublicHost(current.hostname);

    const response = await fetch(current, {
      redirect: 'manual',
      headers: { 'user-agent': 'RPD-Asset-Materializer/1.0', accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif' },
      signal: AbortSignal.timeout(15_000),
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Image source returned an invalid redirect');
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const mimeType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.has(mimeType)) throw new Error('Image source returned an unsupported content type');

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > MAX_ASSET_BYTES) throw new Error('Image exceeds the 15 MB size limit');
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > MAX_ASSET_BYTES) throw new Error('Image is empty or exceeds the 15 MB size limit');
    return { buffer, mimeType };
  }
  throw new Error('Too many image redirects');
}

export async function materializeAsset(url: string): Promise<MaterializedAsset> {
  if (!url || !/^https?:\/\//i.test(url)) {
    return {
      originalUrl: url || '',
      localPath: url || '',
      filename: '',
      mimeType: 'application/octet-stream',
      success: true,
    };
  }

  const fallback: MaterializedAsset = {
    originalUrl: url,
    localPath: url,
    filename: '',
    mimeType: 'application/octet-stream',
    success: false,
  };

  try {
    const source = new URL(url);
    if (source.username || source.password) throw new Error('Credentials in image URLs are not allowed');
    const hash = createHash('sha256').update(source.toString()).digest('hex').substring(0, 16);
    const ext = extname(source.pathname).toLowerCase();
    const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);
    const filename = hash + (allowedExtensions.has(ext) ? ext : '.img');
    const { buffer, mimeType } = await fetchPublicImage(source);

    await mkdir(CACHE_DIR, { recursive: true });
    const localPath = join(CACHE_DIR, filename);
    await writeFile(localPath, buffer);
    return { originalUrl: url, localPath, filename, mimeType, success: true };
  } catch {
    return fallback;
  }
}

export async function materializeAssets(urls: string[]): Promise<MaterializedAsset[]> {
  return Promise.all(urls.filter(Boolean).map(materializeAsset));
}
