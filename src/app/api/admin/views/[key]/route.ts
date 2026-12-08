import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { getPredefinedReportView } from '@/lib/admin-views';

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

/**
 * GET /api/admin/views/[key]
 * Oluşturulmuş bir önceden tanımlı rapor view'ından canlı verileri SELECT * FROM ... LIMIT 50 ile okur.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> }
) {
  try {
    await requireAdmin();
    const { key } = await context.params;
    const definition = getPredefinedReportView(key);

    if (!definition) {
      return noStoreJson({ error: 'Geçersiz rapor view anahtarı.' }, 400);
    }

    const existsCheck = await query<{ viewname: string }>(
      `SELECT viewname
       FROM pg_views
       WHERE schemaname = 'public' AND viewname = $1`,
      [definition.viewName]
    );

    if (!existsCheck.rowCount) {
      return noStoreJson(
        {
          error: `${definition.viewName} henüz oluşturulmamış. Önce "View Oluştur" butonunu kullanın.`,
        },
        404
      );
    }

    const result = await query(definition.selectSql);
    const columns = result.fields.map((field) => field.name);

    return noStoreJson({
      key: definition.key,
      viewName: definition.viewName,
      title: definition.title,
      columns,
      rows: result.rows,
      rowCount: result.rows.length,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
    }
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      return noStoreJson({ error: 'Bu işlem için yönetici yetkisi gerekiyor.' }, 403);
    }
    console.error('Admin view preview GET error:', err instanceof Error ? err.name : 'Error');
    return noStoreJson({ error: 'Rapor view verileri okunurken bir hata oluştu.' }, 500);
  }
}
