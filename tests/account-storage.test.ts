import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STORAGE_PLANS,
  classifyStorageItem,
  computeStorageSummary,
  extractChatIdFromStoragePath,
  formatBytes,
  resolveUserStoragePlan,
} from '../modules/storage/account-storage.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('AccountStorage: classifica corretamente publicações, arquivos, conversas, emblemas/fundos e perfil', () => {
  assert.equal(classifyStorageItem('posts/u1/123_foto.jpg', 'image/jpeg'), 'posts_media');
  assert.equal(classifyStorageItem('posts/u1/123_artigo.pdf', 'application/pdf'), 'files_docs');
  assert.equal(classifyStorageItem('users/u1/chat-attachments/chat_abc/123_img.png', 'image/png'), 'chats');
  assert.equal(classifyStorageItem('users/u1/backgrounds/123_loop.mp4', 'video/mp4'), 'badges_bg');
  assert.equal(classifyStorageItem('users/u1/badges/123_badge.webp', 'image/webp'), 'badges_bg');
  assert.equal(classifyStorageItem('badges/u1/123_badge.gif', 'image/gif'), 'badges_bg');
  assert.equal(classifyStorageItem('avatars/u1/profile_123.jpg', 'image/jpeg'), 'profile');

  assert.equal(
    extractChatIdFromStoragePath('users/u1/chat-attachments/chat_9988/1700_doc.pdf'),
    'chat_9988'
  );
  assert.equal(extractChatIdFromStoragePath('posts/u1/123_foto.jpg'), undefined);
});

test('AccountStorage: formatação de bytes e planos SaaS (Free, Plus, Pro e cota customizada)', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2,0 KB');
  assert.equal(formatBytes(10 * 1024 * 1024), '10,0 MB');
  assert.equal(formatBytes(2 * 1024 * 1024 * 1024), '2,00 GB');

  assert.equal(resolveUserStoragePlan(null).id, 'free');
  assert.equal(resolveUserStoragePlan({ storagePlan: 'plus' }).quotaBytes, STORAGE_PLANS.plus.quotaBytes);
  assert.equal(resolveUserStoragePlan({ storagePlan: 'pro' }).quotaBytes, STORAGE_PLANS.pro.quotaBytes);
  assert.equal(resolveUserStoragePlan({ storagePlan: 'free', storageQuotaBytes: 1024 * 1024 * 1024 }).quotaBytes, 1024 * 1024 * 1024);
});

test('AccountStorage: agrega consumo total, conversa por conversa e itens antigos para limpeza', () => {
  const items = [
    {
      fullPath: 'posts/u1/1_photo.jpg',
      name: '1_photo.jpg',
      sizeBytes: 3 * 1024 * 1024,
      contentType: 'image/jpeg',
      category: 'posts_media' as const,
    },
    {
      fullPath: 'posts/u1/2_ebook.pdf',
      name: '2_ebook.pdf',
      sizeBytes: 12 * 1024 * 1024,
      contentType: 'application/pdf',
      category: 'files_docs' as const,
    },
    {
      fullPath: 'users/u1/chat-attachments/chatA/3_video.mp4',
      name: '3_video.mp4',
      sizeBytes: 8 * 1024 * 1024,
      contentType: 'video/mp4',
      category: 'chats' as const,
      chatId: 'chatA',
    },
    {
      fullPath: 'users/u1/chat-attachments/chatB/4_note.pdf',
      name: '4_note.pdf',
      sizeBytes: 2 * 1024 * 1024,
      contentType: 'application/pdf',
      category: 'chats' as const,
      chatId: 'chatB',
    },
    {
      fullPath: 'users/u1/backgrounds/old_bg.mp4',
      name: 'old_bg.mp4',
      sizeBytes: 6 * 1024 * 1024,
      contentType: 'video/mp4',
      category: 'badges_bg' as const,
      isActiveAsset: false,
    },
    {
      fullPath: 'users/u1/backgrounds/active_bg.mp4',
      name: 'active_bg.mp4',
      sizeBytes: 4 * 1024 * 1024,
      contentType: 'video/mp4',
      category: 'badges_bg' as const,
      isActiveAsset: true,
    },
  ];

  const summary = computeStorageSummary(items, STORAGE_PLANS.free, {
    chatA: { name: 'Turma de Cálculo II', type: 'group' },
    chatB: { name: 'Ana Paula', type: 'direct' },
  });

  assert.equal(summary.totalItems, 6);
  assert.equal(summary.totalBytes, 35 * 1024 * 1024);
  assert.equal(summary.status, 'healthy');
  assert.equal(summary.chatGroups.length, 2);
  // Ordenado da conversa que mais ocupa espaço para a menor
  assert.equal(summary.chatGroups[0].chatName, 'Turma de Cálculo II');
  assert.equal(summary.chatGroups[0].totalBytes, 8 * 1024 * 1024);
  assert.equal(summary.chatGroups[1].chatName, 'Ana Paula');
  // Apenas o fundo inativo vai para unusedBackgrounds (nunca o ativo!)
  assert.equal(summary.unusedBackgrounds.length, 1);
  assert.equal(summary.unusedBackgrounds[0].name, 'old_bg.mp4');
  // Maiores arquivos primeiro
  assert.equal(summary.largestItems[0].name, '2_ebook.pdf');
});

test('AccountStorage: integrado na página de Configurações com barra segmentada, conversa por conversa e limpeza', () => {
  const settingsSrc = readRepoFile('pages/Settings/Settings.tsx');
  assert.ok(settingsSrc.includes('AccountStoragePanel'), 'Settings.tsx deve renderizar AccountStoragePanel');

  const panelSrc = readRepoFile('pages/Settings/components/AccountStoragePanel.tsx');
  assert.ok(panelSrc.includes('Armazenamento da Conta'));
  assert.ok(panelSrc.includes('Conversas ('));
  assert.ok(panelSrc.includes('Arquivos & Fotos'));
  assert.ok(panelSrc.includes('Limpeza'));
  assert.ok(panelSrc.includes('handleCleanChatGroup'));
  assert.ok(panelSrc.includes('handleClearBrowserCache'));
});
