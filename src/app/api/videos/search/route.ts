import { NextResponse } from 'next/server';
import { searchYouTubeVideos, YouTubeApiError } from '@/lib/youtube';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery = (searchParams.get('q') ?? '').trim();

    if (rawQuery.includes('\0') || rawQuery.length > 200) {
      return NextResponse.json(
        { error: 'Arama ifadesi en fazla 200 karakter olabilir.' },
        { status: 400 }
      );
    }

    if (rawQuery.length === 1) {
      return NextResponse.json(
        { error: 'Arama yapmak için en az 2 karakter girin.' },
        { status: 400 }
      );
    }

    const result = await searchYouTubeVideos(rawQuery);
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    if (err instanceof YouTubeApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('YouTube search route error:', err instanceof Error ? err.name : 'Error');
    return NextResponse.json(
      { error: 'Video araması sırasında beklenmeyen bir hata oluştu.' },
      { status: 500 }
    );
  }
}
