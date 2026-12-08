import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getCurrentUser } from '@/lib/auth';
import VideosClient from './VideosClient';

export const metadata: Metadata = {
  title: 'Videolar · StreamFin',
  description: 'YouTube videolarını arayın, resmi gömülü oynatıcıda izleyin ve kendi video listenizi oluşturun.',
};

async function VideosSection() {
  const user = await getCurrentUser();
  return <VideosClient isLoggedIn={Boolean(user)} username={user?.username ?? null} />;
}

export default function VideosPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl p-8 text-sm text-zinc-400" role="status">
          Video modülü yükleniyor…
        </main>
      }
    >
      <VideosSection />
    </Suspense>
  );
}
