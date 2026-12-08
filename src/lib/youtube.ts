import 'server-only';

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string | null;
}

export interface YouTubeSearchResponse {
  source: 'youtube' | 'oembed' | 'preview';
  cached: boolean;
  videos: YouTubeVideoItem[];
  notice?: string;
}

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 dakika — YouTube Data API kotasını korumak için
const MAX_CACHE_ENTRIES = 100;

interface CacheEntry {
  expiresAt: number;
  videos: YouTubeVideoItem[];
}

const globalForYouTube = globalThis as typeof globalThis & {
  ytSearchCache?: Map<string, CacheEntry>;
};

const searchCache = globalForYouTube.ytSearchCache ?? new Map<string, CacheEntry>();
if (process.env.NODE_ENV !== 'production') {
  globalForYouTube.ytSearchCache = searchCache;
}

const PREVIEW_VIDEOS: YouTubeVideoItem[] = [
  {
    videoId: 'M7lc1UVf-VE',
    title: 'YouTube Developers Live: Embedded Web Player Customization',
    channelTitle: 'Google for Developers',
    description: 'Resmi YouTube IFrame Player API tanıtım ve gömülü oynatıcı örneği.',
    thumbnailUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
    publishedAt: '2013-03-19T18:00:00Z',
  },
  {
    videoId: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
    channelTitle: 'Blender',
    description: 'Açık kaynaklı Blender kısa animasyon filmi.',
    thumbnailUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    publishedAt: '2014-11-10T14:00:00Z',
  },
  {
    videoId: 'YE7VzlLtp-4',
    title: 'Big Buck Bunny - Blender Foundation',
    channelTitle: 'Blender Foundation',
    description: 'Blender açık film projesi resmi YouTube yayını.',
    thumbnailUrl: 'https://i.ytimg.com/vi/YE7VzlLtp-4/hqdefault.jpg',
    publishedAt: '2008-05-30T10:00:00Z',
  },
  {
    videoId: 'LXb3EKWsInQ',
    title: 'COSTA RICA IN 4K 60fps HDR (Ultra HD)',
    channelTitle: 'Jacob + Katie Schwarz',
    description: 'Doğa ve yaban hayatı 4K Ultra HD video kaydı.',
    thumbnailUrl: 'https://i.ytimg.com/vi/LXb3EKWsInQ/hqdefault.jpg',
    publishedAt: '2018-02-07T16:00:00Z',
  },
];

function decodeHtmlEntities(input: string): string {
  return input
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

export function isValidYouTubeVideoId(value: unknown): value is string {
  return typeof value === 'string' && YOUTUBE_VIDEO_ID_PATTERN.test(value);
}

/**
 * Kullanıcı doğrudan bir YouTube bağlantısı veya 11 karakterlik video ID girerse çıkarır.
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_VIDEO_ID_PATTERN.test(vParam)) return vParam;

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
      ) {
        return YOUTUBE_VIDEO_ID_PATTERN.test(segments[1]) ? segments[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function isAllowedThumbnailUrl(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string' || value.length > 500) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'i.ytimg.com' ||
      host.endsWith('.ytimg.com') ||
      host === 'yt3.ggpht.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function setCache(key: string, videos: YouTubeVideoItem[]) {
  if (searchCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    videos,
  });
}

function getCache(key: string): YouTubeVideoItem[] | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return entry.videos;
}

interface RawYouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    description?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface RawYouTubeSearchPayload {
  items?: RawYouTubeSearchItem[];
  error?: {
    code?: number;
    message?: string;
    errors?: { reason?: string; message?: string }[];
  };
}

interface RawOEmbedPayload {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
}

async function resolveViaOEmbed(videoId: string): Promise<YouTubeVideoItem> {
  const oembedUrl = new URL('https://www.youtube.com/oembed');
  oembedUrl.searchParams.set('url', `https://www.youtube.com/watch?v=${videoId}`);
  oembedUrl.searchParams.set('format', 'json');

  let response: Response;
  try {
    response = await fetch(oembedUrl, {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
  } catch {
    throw new YouTubeApiError('YouTube servisine şu anda ulaşılamıyor. Lütfen tekrar deneyin.', 503);
  }

  if (response.status === 404 || response.status === 400) {
    throw new YouTubeApiError('Belirtilen YouTube videosu bulunamadı veya gömülmeye uygun değil.', 404);
  }
  if (response.status === 401 || response.status === 403) {
    throw new YouTubeApiError('Bu video gömülü oynatıcıda oynatılmaya izin vermiyor.', 403);
  }
  if (!response.ok) {
    throw new YouTubeApiError('YouTube video bilgisi alınamadı. Lütfen tekrar deneyin.', 502);
  }

  const data = (await response.json()) as RawOEmbedPayload;
  return {
    videoId,
    title: data.title?.trim() || `YouTube Videosu (${videoId})`,
    channelTitle: data.author_name?.trim() || 'YouTube Kanalı',
    description: 'YouTube bağlantısı üzerinden yüklendi.',
    thumbnailUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    publishedAt: null,
  };
}

export async function searchYouTubeVideos(rawQuery: string): Promise<YouTubeSearchResponse> {
  const queryText = rawQuery.trim();

  // Kullanıcı doğrudan YouTube linki veya 11 karakterlik video ID yapıştırdıysa kota harcamadan oEmbed ile çöz
  const directVideoId = extractYouTubeVideoId(queryText);
  if (directVideoId) {
    const cacheKey = `id:${directVideoId}`;
    const cached = getCache(cacheKey);
    if (cached) {
      return { source: 'oembed', cached: true, videos: cached };
    }
    const item = await resolveViaOEmbed(directVideoId);
    setCache(cacheKey, [item]);
    return { source: 'oembed', cached: false, videos: [item] };
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    const needle = queryText.toLocaleLowerCase('tr');
    const filtered = needle
      ? PREVIEW_VIDEOS.filter(
          (v) =>
            v.title.toLocaleLowerCase('tr').includes(needle) ||
            v.channelTitle.toLocaleLowerCase('tr').includes(needle) ||
            v.description.toLocaleLowerCase('tr').includes(needle)
        )
      : PREVIEW_VIDEOS;

    return {
      source: 'preview',
      cached: false,
      videos: filtered.length ? filtered : PREVIEW_VIDEOS,
      notice:
        'Canlı anahtar kelime araması için .env.local dosyasına YOUTUBE_API_KEY ekleyin. Önizleme videoları veya doğrudan bir YouTube bağlantısı yapıştırarak arama yapabilirsiniz.',
    };
  }

  if (!queryText) {
    return {
      source: 'youtube',
      cached: false,
      videos: PREVIEW_VIDEOS,
      notice: 'YouTube Data API kotasını korumak için arama kutusuna bir konu yazıp "Ara" butonuna basın.',
    };
  }

  const normalizedKey = `q:${queryText.toLocaleLowerCase('tr')}`;
  const cached = getCache(normalizedKey);
  if (cached) {
    return { source: 'youtube', cached: true, videos: cached };
  }

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('safeSearch', 'moderate');
  url.searchParams.set('maxResults', '12');
  url.searchParams.set('q', queryText);
  url.searchParams.set('key', apiKey);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
  } catch {
    throw new YouTubeApiError('YouTube Data API sunucusuna ulaşılamadı. Lütfen biraz sonra tekrar deneyin.', 503);
  }

  const payload = (await response.json().catch(() => ({}))) as RawYouTubeSearchPayload;

  if (!response.ok) {
    const reason = payload.error?.errors?.[0]?.reason;
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || response.status === 429) {
      throw new YouTubeApiError(
        'YouTube Data API günlük kotası doldu. Bir süre sonra tekrar deneyin veya doğrudan bir YouTube video bağlantısı yapıştırın.',
        429
      );
    }
    if (reason === 'keyInvalid' || response.status === 400 || response.status === 403) {
      throw new YouTubeApiError(
        'YouTube API anahtarı doğrulanamadı. Sunucudaki YOUTUBE_API_KEY ayarını kontrol edin.',
        502
      );
    }
    throw new YouTubeApiError('YouTube araması şu anda gerçekleştirilemiyor. Lütfen tekrar deneyin.', 502);
  }

  const videos: YouTubeVideoItem[] = (payload.items ?? [])
    .filter((item): item is RawYouTubeSearchItem & { id: { videoId: string } } =>
      Boolean(item.id?.videoId && YOUTUBE_VIDEO_ID_PATTERN.test(item.id.videoId))
    )
    .map((item) => {
      const videoId = item.id.videoId;
      const snippet = item.snippet;
      return {
        videoId,
        title: decodeHtmlEntities(snippet?.title?.trim() || 'Adsız YouTube Videosu'),
        channelTitle: decodeHtmlEntities(snippet?.channelTitle?.trim() || 'Bilinmeyen Kanal'),
        description: decodeHtmlEntities(snippet?.description?.trim() || ''),
        thumbnailUrl:
          snippet?.thumbnails?.high?.url ||
          snippet?.thumbnails?.medium?.url ||
          snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        publishedAt: snippet?.publishedAt ?? null,
      };
    });

  setCache(normalizedKey, videos);

  return {
    source: 'youtube',
    cached: false,
    videos,
  };
}
