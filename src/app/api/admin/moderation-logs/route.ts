import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

const ALLOWED_ACTIONS = new Set(['hide', 'unhide', 'delete']);

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

/**
 * GET /api/admin/moderation-logs
 * Yöneticilerin yaptığı yorum moderasyon işlemlerini denetim günlüğü olarak döndürür (JOIN + filtreleme).
 */
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const rawAction = (searchParams.get('action') ?? 'all').trim().toLowerCase();
    const actionFilter = rawAction === 'all' ? null : rawAction;

    if (actionFilter !== null && !ALLOWED_ACTIONS.has(actionFilter)) {
      return noStoreJson({ error: 'Geçersiz moderasyon işlem filtresi.' }, 400);
    }

    const result = await query(
      `SELECT
         ml.log_id,
         ml.action,
         ml.reason,
         ml.created_at,
         admin_u.username AS admin_username,
         mr.review_id,
         mr.media_type,
         mr.media_title,
         mr.rating,
         mr.is_hidden,
         author_u.username AS author_username
       FROM moderation_logs ml
       INNER JOIN users admin_u ON admin_u.user_id = ml.admin_user_id
       INNER JOIN media_reviews mr ON mr.review_id = ml.review_id
       INNER JOIN users author_u ON author_u.user_id = mr.user_id
       WHERE ($1::text IS NULL OR ml.action = $1)
       ORDER BY ml.created_at DESC, ml.log_id DESC
       LIMIT 50`,
      [actionFilter]
    );

    return noStoreJson({ logs: result.rows });
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
    }
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      return noStoreJson({ error: 'Bu işlem için yönetici yetkisi gerekiyor.' }, 403);
    }
    console.error('Moderation logs GET error:', err instanceof Error ? err.name : 'Error');
    return noStoreJson({ error: 'Moderasyon kayıtları alınırken bir hata oluştu.' }, 500);
  }
}
