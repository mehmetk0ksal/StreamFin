import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import type { SavedVideoRecord } from '../route';

const MAX_NOTE_LENGTH = 1000;

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function parseSavedVideoId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 2147483647) return null;
  return parsed;
}

/**
 * PATCH /api/videos/saved/[id]
 * Kullanıcının yalnızca KENDİ kayıtlı videosundaki kişisel notunu günceller (DML - UPDATE).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const savedVideoId = parseSavedVideoId(id);

    if (!savedVideoId) {
      return noStoreJson({ error: 'Geçersiz kayıtlı video kimliği.' }, 400);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return noStoreJson({ error: 'Geçerli bir JSON verisi gönderin.' }, 400);
    }

    const { personal_note } = body as Record<string, unknown>;
    if (typeof personal_note !== 'string' || personal_note.includes('\0')) {
      return noStoreJson({ error: 'Geçerli bir kişisel not metni gönderin.' }, 400);
    }

    const trimmedNote = personal_note.trim();
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      return noStoreJson(
        { error: `Kişisel not en fazla ${MAX_NOTE_LENGTH} karakter olabilir.` },
        400
      );
    }

    const updated = await query<SavedVideoRecord>(
      `UPDATE saved_videos
       SET personal_note = $1
       WHERE saved_video_id = $2 AND user_id = $3
       RETURNING saved_video_id, user_id, youtube_video_id, video_title,
                 channel_title, thumbnail_url, personal_note, saved_at`,
      [trimmedNote, savedVideoId, user.user_id]
    );

    if (!updated.rowCount) {
      return noStoreJson({ error: 'Kayıtlı video bulunamadı veya bu işlem için yetkiniz yok.' }, 404);
    }

    return noStoreJson({ video: updated.rows[0] });
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
    }
    console.error('Saved video PATCH error:', err instanceof Error ? err.name : 'Error');
    return noStoreJson({ error: 'Video notu güncellenirken bir hata oluştu.' }, 500);
  }
}

/**
 * DELETE /api/videos/saved/[id]
 * Kullanıcının yalnızca KENDİ kayıtlı videosunu listeden siler (DML - DELETE).
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const savedVideoId = parseSavedVideoId(id);

    if (!savedVideoId) {
      return noStoreJson({ error: 'Geçersiz kayıtlı video kimliği.' }, 400);
    }

    const deleted = await query<{ saved_video_id: number }>(
      `DELETE FROM saved_videos
       WHERE saved_video_id = $1 AND user_id = $2
       RETURNING saved_video_id`,
      [savedVideoId, user.user_id]
    );

    if (!deleted.rowCount) {
      return noStoreJson({ error: 'Kayıtlı video bulunamadı veya bu işlem için yetkiniz yok.' }, 404);
    }

    return noStoreJson({ deleted: true, saved_video_id: deleted.rows[0].saved_video_id });
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
    }
    console.error('Saved video DELETE error:', err instanceof Error ? err.name : 'Error');
    return noStoreJson({ error: 'Video silinirken bir hata oluştu.' }, 500);
  }
}
