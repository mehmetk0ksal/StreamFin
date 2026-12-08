'use client';

import { useState } from 'react';
import ReviewModeration from './ReviewModeration';
import ModerationLogs from './ModerationLogs';
import AdminReports from './AdminReports';
import ReportViewsManager from './ReportViewsManager';
import admin from './admin.module.css';

type AdminTab = 'moderation' | 'logs' | 'reports' | 'views';

const TABS: { key: AdminTab; label: string }[] = [
  { key: 'moderation', label: 'Değerlendirme Moderasyonu' },
  { key: 'logs', label: 'Moderasyon Kayıtları' },
  { key: 'reports', label: 'Veritabanı Raporları (DQL)' },
  { key: 'views', label: 'Rapor View Yönetimi (DDL)' },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>('moderation');

  return (
    <div>
      <nav className={admin.tabBar} aria-label="Yönetim paneli sekmeleri">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`${admin.tabBtn} ${activeTab === tab.key ? admin.tabBtnActive : ''}`}
            aria-pressed={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'moderation' && <ReviewModeration />}
      {activeTab === 'logs' && <ModerationLogs />}
      {activeTab === 'reports' && <AdminReports />}
      {activeTab === 'views' && <ReportViewsManager />}
    </div>
  );
}
