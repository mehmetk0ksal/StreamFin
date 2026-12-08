import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { isAllowedThumbnailUrl, isValidYouTubeVideoId } from '@/lib/youtube';

export interface SavedVideoRecord {
  saved_video_id: number;
  user_id: number;
  youtube_video_id: string;
  video_title: string;
  channel_title: string | null;
  thumbnail_url: string | null;
  personal_note: string | null;
  saved_at: string;
}

const MAX_NOTE_LENGTH = 1000;

function escapeLike(value: string): string {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

/**
 * GET /api/videos/saved
 * Giriş yapmış kullanıcının kendi kayıtlı YouTube video listesini döndürür (DQL - SELECT + filtreleme).
 */
export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('q') ?? '').trim();

    if (search.includes('\0') || search.length > 200) {
      return noStoreJson({ error: 'Geçersiz arama ifadesi.' }, 400);
    }

    const pattern = search ? escapeLike(search) : null;

    const result = await query<SavedVideoRecord>(
      `SELECT saved_video_id, user_id, youtube_video_id, video_title,
              channel_title, thumbnail_url, personal_note, saved_at
       FROM saved_videos
       WHERE user_id = $1
         AND (
           $2::text IS NULL
           OR video_title ILIKE $2 ESCAPE '\\'
           OR COALESCE(channel_title, '') ILIKE $2 ESCAPE '\\'
           OR COALESCE(personal_note, '') ILIKE $2 ESCAPE '\\'
         )
       ORDER BY saved_at DESC, saved_video_id DESC`,
      [user.user_id, pattern]
    );

    return noStoreJson({ videos: result.rows });
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
    }
    console.error('Saved videos GET error:', err instanceof Error ? err.name : 'Error');
    return noStoreJson({ error: 'Kayıtlı videolar alınırken bir hata oluştu.' }, 500);
  }
}

/**
 * POST /api/videos/saved
 * Giriş yapmış kullanıcının listesine yeni bir YouTube video referansı ekler (DML - INSERT).
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return noStoreJson({ error: 'Geçerli bir JSON verisi gönderin.' }, 400);
    }

    const { youtube_video_id, video_title, channel_title, thumbnail_url, personal_note } =
      body as Record<string, unknown>;

    if (!isValidYouTubeVideoId(youtube_video_id)) {
      return noStoreJson({ error: 'Geçerli bir YouTube video kimliği belirtin.' }, 400);
    }

    const title = typeof video_title === 'string' ? video_title.trim() : '';
    if (!title || title.includes('\0') || Array.from(title).length > 255) {
      return noStoreJson({ error: 'Video başlığı 1 ile 255 karakter arasında olmalıdır.' }, 400);
    }

    const channel =
      typeof channel_title === 'string' && !channel_title.includes('\0')
        ? channel_title.trim().slice(0, 150) || null
        : null;

    if (!isAllowedThumbnailUrl(thumbnail_url)) {
      return noStoreJson({ error: 'Geçersiz küçük resim bağlantısı.' }, 400);
    }
    const safeThumbnail =
      typeof thumbnail_url === 'string' && thumbnail_url.trim()
        ? thumbnail_url.trim()
        : `https://i.ytimg.com/vi/${youtube_video_id}/hqdefault.jpg`;

    const note = typeof personal_note === 'string' ? personal_note.trim() : '';
    if (note.includes('\0') || note.length > MAX_NOTE_LENGTH) {
      return noStoreJson(
        { error: `Kişisel not en fazla ${MAX_NOTE_LENGTH} karakter olabilir.` },
        400
      );
    }

    const inserted = await query<SavedVideoRecord>(
      `INSERT INTO saved_videos (
         user_id, youtube_video_id, video_title, channel_title, thumbnail_url, personal_note
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING saved_video_id, user_id, youtube_video_id, video_title,
                 channel_title, thumbnail_url, personal_note, saved_at`,
      [user.user_id, youtube_video_id, title, channel, safeThumbnail, note]
    );

    return noStoreJson({ video: inserted.rows[0] }, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
    }
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
      return noStoreJson({ error: 'Bu video zaten kayıtlı listenizde bulunuyor.' }, 409);
    }
    console.error('Saved videos POST error:', err instanceof Error ? err.name : 'Error');
    return noStoreJson({ error: 'Video kaydedilirken bir hata oluştu.' }, 500);
  }
}
