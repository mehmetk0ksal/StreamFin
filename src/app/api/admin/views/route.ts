import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { getPredefinedReportView, PREDEFINED_REPORT_VIEWS } from '@/lib/admin-views';

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function handleAdminError(err: unknown, label: string) {
  if (err instanceof Error && err.message === 'UNAUTHORIZED') {
    return noStoreJson({ error: 'Oturum açmanız gerekiyor.' }, 401);
  }
  if (err instanceof Error && err.message === 'FORBIDDEN') {
    return noStoreJson({ error: 'Bu işlem için yönetici yetkisi gerekiyor.' }, 403);
  }
  console.error(`${label} error:`, err instanceof Error ? err.name : 'Error');
  return noStoreJson({ error: 'Rapor view işlemi sırasında bir hata oluştu.' }, 500);
}

/**
 * GET /api/admin/views
 * Önceden tanımlı rapor view'larını ve PostgreSQL pg_views sistem kataloğundaki güncel varlık durumlarını döndürür.
 */
export async function GET() {
  try {
    await requireAdmin();

    const viewNames = PREDEFINED_REPORT_VIEWS.map((v) => v.viewName);
    const existingResult = await query<{ viewname: string }>(
      `SELECT viewname
       FROM pg_views
       WHERE schemaname = 'public'
         AND viewname = ANY($1::text[])`,
      [viewNames]
    );

    const existingSet = new Set(existingResult.rows.map((row) => row.viewname));

    const views = PREDEFINED_REPORT_VIEWS.map((view) => ({
      key: view.key,
      viewName: view.viewName,
      title: view.title,
      description: view.description,
      createSql: view.createSql,
      dropSql: view.dropSql,
      exists: existingSet.has(view.viewName),
    }));

    return noStoreJson({ views });
  } catch (err) {
    return handleAdminError(err, 'Admin views GET');
  }
}

/**
 * POST /api/admin/views
 * Yalnızca önceden tanımlı izinli listedeki (allowlist) bir rapor view'ını CREATE OR REPLACE VIEW (DDL) ile oluşturur.
 */
export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => null);
    const key =
      body && typeof body === 'object' && 'key' in body && typeof body.key === 'string'
        ? body.key.trim()
        : '';

    const definition = getPredefinedReportView(key);
    if (!definition) {
      return noStoreJson({ error: 'Geçersiz veya tanımsız rapor view anahtarı.' }, 400);
    }

    await query(definition.createSql);

    return noStoreJson(
      {
        created: true,
        key: definition.key,
        viewName: definition.viewName,
        message: `${definition.viewName} view'ı başarıyla oluşturuldu.`,
      },
      201
    );
  } catch (err) {
    return handleAdminError(err, 'Admin views POST');
  }
}

/**
 * DELETE /api/admin/views
 * Yalnızca önceden tanımlı izinli listedeki (allowlist) bir rapor view'ını DROP VIEW IF EXISTS (DDL) ile siler.
 */
export async function DELETE(request: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    let key = (searchParams.get('key') ?? '').trim();

    if (!key) {
      const body = await request.json().catch(() => null);
      if (body && typeof body === 'object' && 'key' in body && typeof body.key === 'string') {
        key = body.key.trim();
      }
    }

    const definition = getPredefinedReportView(key);
    if (!definition) {
      return noStoreJson({ error: 'Geçersiz veya tanımsız rapor view anahtarı.' }, 400);
    }

    await query(definition.dropSql);

    return noStoreJson({
      dropped: true,
      key: definition.key,
      viewName: definition.viewName,
      message: `${definition.viewName} view'ı veritabanından kaldırıldı.`,
    });
  } catch (err) {
    return handleAdminError(err, 'Admin views DELETE');
  }
}
