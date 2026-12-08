import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { getCurrentUser } from '@/lib/auth';
import styles from '@/components/Library.module.css';
import AdminDashboard from './AdminDashboard';

export const metadata: Metadata = { title: 'Yönetim Paneli · StreamFin' };

export default function AdminPage() {
  return (
    <main className={styles.library}>
      <h1>Yönetim Paneli</h1>
      <Suspense fallback={<p role="status" className={styles.muted}>Oturum kontrol ediliyor…</p>}>
        <AdminContent />
      </Suspense>
    </main>
  );
}

async function AdminContent() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className={styles.prompt}>
        <p>Yönetim paneline erişmek için giriş yap.</p>
        <Link href="/login" className={styles.primary}>Giriş yap</Link>
      </div>
    );
  }
  if (user.role_name !== 'admin') {
    return <p className={styles.prompt}>Bu sayfaya yalnızca yöneticiler erişebilir.</p>;
  }
  return <AdminDashboard />;
}
