import { requireAdmin, type SessionUser } from '@/lib/auth';
import { libraryQuery, libraryTransaction } from '@/lib/library-db';
import { integer, jsonBody, LibraryError, libraryErrorResponse, requireRecord } from '@/lib/library-input';
import type { Review } from '@/lib/library-types';

const PAGE_SIZE = 25;

type ModerationReview = Pick<Review,
    'review_id' | 'username' | 'media_type' | 'media_title' | 'season_number' |
    'episode_number' | 'rating' | 'review_text' | 'is_hidden'
>;

async function adminResponse(work: (admin: SessionUser) => Promise<unknown>) {
    let response: Response;
    try {
        const admin = await requireAdmin();
        response = Response.json(await work(admin));
    } catch (error) {
        response = error instanceof Error && error.message === 'FORBIDDEN'
            ? Response.json({ error: 'Bu işlem için yönetici yetkisi gerekiyor.' }, { status: 403 })
            : libraryErrorResponse(error);
    }
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
}

export function GET(request: Request) {
    return adminResponse(async () => {
        const cursor = new URL(request.url).searchParams.get('before');
        const before = cursor === null ? null : integer(cursor, 'İnceleme kimliği');
        const rows = await libraryQuery<ModerationReview>(
            `SELECT r.review_id, u.username, r.media_type, r.media_title, r.season_number,
                    r.episode_number, r.rating, r.review_text, r.is_hidden
             FROM media_reviews r JOIN users u ON u.user_id = r.user_id
             WHERE ($1::int IS NULL OR r.review_id < $1)
             ORDER BY r.review_id DESC LIMIT $2`,
            [before, PAGE_SIZE + 1]
        );
        const reviews = rows.slice(0, PAGE_SIZE);
        const nextCursor = rows.length > PAGE_SIZE ? reviews[PAGE_SIZE - 1].review_id : null;
        return { reviews, nextCursor };
    });
}

export function PATCH(request: Request) {
    return adminResponse(async (admin) => {
        const body = await jsonBody(request);
        const id = integer(body.review_id, 'İnceleme kimliği');
        const hidden = body.is_hidden;
        if (typeof hidden !== 'boolean') throw new LibraryError('Geçerli bir görünürlük durumu belirtin.');
        const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
        if (!reason || reason.length > 1000 || reason.includes('\0')) {
            throw new LibraryError('Moderasyon gerekçesi 1 ile 1000 karakter arasında olmalıdır.');
        }

        return libraryTransaction(async (run) => {
            const [review] = await run<Pick<Review, 'is_hidden'>>(
                'SELECT is_hidden FROM media_reviews WHERE review_id = $1 FOR UPDATE', [id]
            );
            if (requireRecord(review).is_hidden === hidden) return { is_hidden: hidden };

            await run('UPDATE media_reviews SET is_hidden = $2 WHERE review_id = $1', [id, hidden]);
            await run(
                `INSERT INTO moderation_logs (admin_user_id, review_id, action, reason)
                 VALUES ($1, $2, $3, $4)`,
                [admin.user_id, id, hidden ? 'hide' : 'unhide', reason]
            );
            return { is_hidden: hidden };
        });
    });
}
