import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();
const db = admin.firestore();

type NotificationCategory =
  | 'chat'
  | 'notice'
  | 'reminder'
  | 'event'
  | 'connection'
  | 'academic';

const ALLOWED_ROUTE_PREFIXES = [
  '/home',
  '/mensagens',
  '/notificacoes',
  '/eventos',
  '/disciplinas',
  '/conexoes',
  '/calendario',
  '/perfil',
  '/pesquisas',
  '/comunidades',
  '/configuracoes',
  '/badges',
];

function sanitizeRoute(raw?: string, fallback = '/notificacoes'): string {
  const val = String(raw || '').trim();
  if (!val || /^(javascript|data|vbscript|http|https):/i.test(val) || val.startsWith('//')) {
    return fallback;
  }
  const normalized = val.startsWith('/#/') ? val.slice(2) : val.startsWith('#/') ? val.slice(1) : val;
  if (!normalized.startsWith('/')) return fallback;
  const ok = ALLOWED_ROUTE_PREFIXES.some(
    (p) => normalized === p || normalized.startsWith(`${p}/`) || normalized.startsWith(`${p}?`)
  );
  return ok ? normalized : fallback;
}

function mapTypeToCategory(type?: string): NotificationCategory {
  switch (String(type || '').toLowerCase()) {
    case 'chat':
    case 'message':
      return 'chat';
    case 'reminder':
      return 'reminder';
    case 'event':
    case 'certificate':
      return 'event';
    case 'connection':
      return 'connection';
    case 'academic':
    case 'badge':
      return 'academic';
    default:
      return 'notice';
  }
}

async function isCallerAdmin(uid?: string): Promise<boolean> {
  if (!uid) return false;
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) return false;
  const role = String(snap.data()?.role || '').toLowerCase();
  return role === 'admin' || snap.data()?.isAdmin === true;
}

async function resolveUserAvatarUrl(uid?: string, fallbackUrl?: string): Promise<string> {
  if (typeof fallbackUrl === 'string' && /^https?:\/\//i.test(fallbackUrl.trim())) {
    return fallbackUrl.trim();
  }
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return '';
  try {
    const snap = await db.doc(`users/${cleanUid}`).get();
    if (!snap.exists) return '';
    const data = snap.data() || {};
    const candidates = [data.photoURL, data.avatar, data.profilePhoto];
    for (const c of candidates) {
      if (typeof c === 'string' && /^https?:\/\//i.test(c.trim())) {
        return c.trim();
      }
    }
  } catch {
    return '';
  }
  return '';
}

async function loadGlobalPushConfig() {
  const snap = await db.doc('systemConfig/notifications').get();
  const data = snap.exists ? snap.data() : {};
  return {
    enabled: data?.enabled !== false,
    maxTestPushesPerHour: Number(data?.maxTestPushesPerHour) || 15,
    categories: {
      chat: data?.categories?.chat !== false,
      notice: data?.categories?.notice !== false,
      reminder: data?.categories?.reminder !== false,
      event: data?.categories?.event !== false,
      connection: data?.categories?.connection !== false,
      academic: data?.categories?.academic !== false,
    } as Record<NotificationCategory, boolean>,
    templates: {
      chatTitle: String(data?.templates?.chatTitle || 'Nova mensagem de {sender}'),
      chatPrivateBody: String(
        data?.templates?.chatPrivateBody || 'Você recebeu uma nova mensagem no THOTH.'
      ),
    },
  };
}

async function collectActiveTokensForUser(uid: string): Promise<{
  tokens: string[];
  deviceTokenMap: Map<string, string>;
}> {
  const deviceTokenMap = new Map<string, string>();
  const tokenSet = new Set<string>();

  const devicesSnap = await db.collection(`users/${uid}/pushDevices`).get();
  devicesSnap.docs.forEach((d) => {
    const data = d.data();
    if (data?.active !== false && typeof data?.token === 'string' && data.token.trim()) {
      tokenSet.add(data.token.trim());
      deviceTokenMap.set(data.token.trim(), d.id);
    }
  });

  const userSnap = await db.doc(`users/${uid}`).get();
  const legacyTokens = userSnap.data()?.fcmTokens;
  if (Array.isArray(legacyTokens)) {
    legacyTokens.forEach((t: unknown) => {
      if (typeof t === 'string' && t.trim()) {
        tokenSet.add(t.trim());
      }
    });
  }

  return { tokens: Array.from(tokenSet), deviceTokenMap };
}

async function pruneInvalidTokens(
  uid: string,
  invalidTokens: string[],
  deviceTokenMap: Map<string, string>
) {
  if (invalidTokens.length === 0) return;
  const batch = db.batch();
  for (const tok of invalidTokens) {
    const devId = deviceTokenMap.get(tok);
    if (devId) {
      batch.delete(db.doc(`users/${uid}/pushDevices/${devId}`));
    }
  }
  batch.set(
    db.doc(`users/${uid}`),
    { fcmTokens: admin.firestore.FieldValue.arrayRemove(...invalidTokens) },
    { merge: true }
  );
  await batch.commit().catch(() => {});
}

/**
 * Envia payload FCM data-only (evita duplicação no navegador) com deduplicação,
 * limpeza automática de tokens inválidos e trilha de auditoria sem expor tokens ou conteúdo privado.
 */
async function dispatchPushToUser(params: {
  recipientUid: string;
  category: NotificationCategory;
  title: string;
  body: string;
  route: string;
  idempotencyKey: string;
  notificationId?: string;
  tag?: string;
  chatId?: string;
  iconUrl?: string;
  imageUrl?: string;
  contextLabel?: string;
  bypassPreferences?: boolean;
  forceSystemNotification?: boolean;
}): Promise<{
  status: 'accepted_by_fcm' | 'skipped_by_preference' | 'no_active_devices' | 'failed';
  acceptedCount: number;
  failedCount: number;
  prunedTokens: number;
  correlationId: string;
  reason?: string;
}> {
  const correlationId = `corr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Idempotência: evita duplicar push para o mesmo evento e destinatário
  const deliveryRef = db.doc(`pushDeliveries/${params.idempotencyKey}`);
  const existingDelivery = await deliveryRef.get();
  if (existingDelivery.exists) {
    return {
      status: 'skipped_by_preference',
      acceptedCount: 0,
      failedCount: 0,
      prunedTokens: 0,
      correlationId,
      reason: 'duplicate_idempotency_key',
    };
  }

  const globalCfg = await loadGlobalPushConfig();
  const userSnap = await db.doc(`users/${params.recipientUid}`).get();
  const userPrefs = userSnap.data()?.notificationPreferences || {};

  if (!params.bypassPreferences) {
    if (!globalCfg.enabled || globalCfg.categories[params.category] === false) {
      await deliveryRef.set({
        recipientUid: params.recipientUid,
        category: params.category,
        status: 'skipped_by_preference',
        reason: 'global_disabled',
        correlationId,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return {
        status: 'skipped_by_preference',
        acceptedCount: 0,
        failedCount: 0,
        prunedTokens: 0,
        correlationId,
        reason: 'global_disabled',
      };
    }

    const userPushEnabled = userPrefs.pushEnabled !== false;
    const catEnabled = userPrefs.categories?.[params.category] !== false;
    const mutedChats: string[] = Array.isArray(userPrefs.mutedChats) ? userPrefs.mutedChats : [];
    const isMuted = params.category === 'chat' && Boolean(params.chatId && mutedChats.includes(params.chatId));

    if (!userPushEnabled || !catEnabled || isMuted) {
      await deliveryRef.set({
        recipientUid: params.recipientUid,
        category: params.category,
        status: 'skipped_by_preference',
        reason: isMuted ? 'chat_muted' : 'user_preference',
        correlationId,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return {
        status: 'skipped_by_preference',
        acceptedCount: 0,
        failedCount: 0,
        prunedTokens: 0,
        correlationId,
        reason: isMuted ? 'chat_muted' : 'user_preference',
      };
    }
  }

  const { tokens, deviceTokenMap } = await collectActiveTokensForUser(params.recipientUid);
  if (tokens.length === 0) {
    await deliveryRef.set({
      recipientUid: params.recipientUid,
      category: params.category,
      status: 'no_active_devices',
      correlationId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return {
      status: 'no_active_devices',
      acceptedCount: 0,
      failedCount: 0,
      prunedTokens: 0,
      correlationId,
      reason: 'no_active_devices',
    };
  }

  // Payload data-only (o Service Worker único exibe 1 notificação em background; foreground usa onMessage)
  const safeRoute = sanitizeRoute(params.route);
  const multicastMessage: admin.messaging.MulticastMessage = {
    tokens,
    data: {
      title: String(params.title || 'THOTH').slice(0, 100),
      body: String(params.body || '').slice(0, 180),
      route: safeRoute,
      category: params.category,
      notificationId: params.notificationId || '',
      tag: params.tag || params.category,
      idempotencyKey: params.idempotencyKey,
      correlationId,
      iconUrl: params.iconUrl && /^https?:\/\//i.test(params.iconUrl) ? params.iconUrl : '',
      imageUrl: params.imageUrl && /^https?:\/\//i.test(params.imageUrl) ? params.imageUrl : '',
      contextLabel: params.contextLabel || '',
      forceSystemNotification: params.forceSystemNotification ? 'true' : 'false',
    },
    webpush: {
      headers: {
        Urgency: params.category === 'chat' || params.category === 'reminder' ? 'high' : 'normal',
      },
    },
  };

  try {
    const response = await admin.messaging().sendEachForMulticast(multicastMessage);
    const invalidTokens: string[] = [];

    response.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code || '';
        if (
          code === 'messaging/invalid-registration-token' ||
          code === 'messaging/registration-token-not-registered'
        ) {
          invalidTokens.push(tokens[idx]);
        }
      }
    });

    await pruneInvalidTokens(params.recipientUid, invalidTokens, deviceTokenMap);

    const status = response.successCount > 0 ? 'accepted_by_fcm' : 'failed';
    console.log('[PushDispatch]', {
      category: params.category,
      status,
      acceptedCount: response.successCount,
      failedCount: response.failureCount,
      prunedTokens: invalidTokens.length,
      correlationId,
    });
    await deliveryRef.set({
      recipientUid: params.recipientUid,
      category: params.category,
      status,
      acceptedCount: response.successCount,
      failedCount: response.failureCount,
      prunedTokens: invalidTokens.length,
      correlationId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return {
      status,
      acceptedCount: response.successCount,
      failedCount: response.failureCount,
      prunedTokens: invalidTokens.length,
      correlationId,
    };
  } catch (err: any) {
    await deliveryRef.set({
      recipientUid: params.recipientUid,
      category: params.category,
      status: 'failed',
      errorCode: String(err?.code || 'fcm_send_error'),
      correlationId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return {
      status: 'failed',
      acceptedCount: 0,
      failedCount: tokens.length,
      prunedTokens: 0,
      correlationId,
      reason: String(err?.code || 'fcm_send_error'),
    };
  }
}

/**
 * 1. Trigger unificado para qualquer notificação in-app criada em /notifications/{notificationId}
 * (avisos, eventos, conexões, lembretes, atividades acadêmicas).
 */
export const onNotificationCreated = functions.firestore
  .document('notifications/{notificationId}')
  .onCreate(async (snap, context) => {
    const notif = snap.data();
    const notificationId = context.params.notificationId;
    if (!notif?.userId || notif?.skipPush === true) return null;

    const category = mapTypeToCategory(notif.type);
    const defaultRoute =
      category === 'connection'
        ? '/conexoes'
        : category === 'event'
        ? '/eventos'
        : category === 'academic'
        ? '/disciplinas'
        : '/notificacoes';
    const route = sanitizeRoute(notif.metadata?.route || notif.metadata?.url || defaultRoute);

    const rawTitle = String(notif.title || 'Nova atualização').trim();
    const rawDesc = String(notif.desc || '').trim();
    const disciplineName = String(notif.metadata?.disciplineName || '').trim();

    let formattedTitle = rawTitle;
    let formattedBody = rawDesc || 'Toque para visualizar no THOTH.';
    let contextLabel = '';

    if (category === 'connection') {
      formattedTitle = rawTitle.startsWith('🤝') ? rawTitle : `🤝 ${rawTitle}`;
      contextLabel = 'Pedido de conexão';
    } else if (category === 'event') {
      formattedTitle = rawTitle.startsWith('🎓') ? rawTitle : `🎓 ${rawTitle}`;
      contextLabel = 'Eventos & Certificados';
    } else if (category === 'reminder') {
      formattedTitle = rawTitle.startsWith('⏰') ? rawTitle : `⏰ ${rawTitle}`;
      contextLabel = 'Lembrete';
    } else if (category === 'academic' || category === 'notice') {
      const prefix = disciplineName ? `📚 ${disciplineName}` : '📢 Aviso';
      formattedTitle = rawTitle.includes('•') ? rawTitle : `${prefix} • ${rawTitle}`;
      contextLabel = disciplineName || 'Aviso Acadêmico';
    }

    const senderUidForAvatar =
      notif.metadata?.fromUserId ||
      notif.metadata?.senderId ||
      notif.metadata?.actorId ||
      notif.fromUserId ||
      notif.senderId ||
      '';
    const resolvedIconUrl = await resolveUserAvatarUrl(
      senderUidForAvatar,
      typeof notif.avatar === 'string' ? notif.avatar : ''
    );

    return dispatchPushToUser({
      recipientUid: String(notif.userId),
      category,
      title: formattedTitle,
      body: formattedBody,
      route,
      iconUrl: resolvedIconUrl,
      contextLabel,
      idempotencyKey: `notif_${notificationId}_${notif.userId}`,
      notificationId,
      tag: `${category}_${notif.metadata?.entityId || notificationId}`,
    });
  });

/**
 * 2. Trigger para novas mensagens de chat em /chats/{chatId}/messages/{messageId}.
 * Diferencia conversa privada, chat de disciplina e grupo, inclui avatar do remetente e prévia da mensagem.
 */
export const onChatMessageCreated = functions.firestore
  .document('chats/{chatId}/messages/{messageId}')
  .onCreate(async (snap, context) => {
    const msg = snap.data();
    const { chatId, messageId } = context.params;
    const senderId = String(msg?.senderId || '');
    if (!senderId) return null;

    const chatSnap = await db.doc(`chats/${chatId}`).get();
    if (!chatSnap.exists) return null;
    const chatData = chatSnap.data() || {};
    const members: string[] = Array.isArray(chatData.members) ? chatData.members : [];
    const recipients = members.filter((uid) => uid && uid !== senderId);
    if (recipients.length === 0) return null;

    const senderSnap = await db.doc(`users/${senderId}`).get();
    const senderData = senderSnap.data() || {};
    const senderName =
      senderData.fullName || senderData.name || msg?.senderName || 'Alguém';
    const senderAvatar =
      typeof senderData.photoURL === 'string' && /^https?:\/\//i.test(senderData.photoURL)
        ? senderData.photoURL
        : typeof senderData.avatar === 'string' && /^https?:\/\//i.test(senderData.avatar)
        ? senderData.avatar
        : typeof msg?.senderAvatar === 'string' && /^https?:\/\//i.test(msg.senderAvatar)
        ? msg.senderAvatar
        : '';

    // Identifica contexto: Disciplina vs Grupo vs Privado
    const isDisciplineChat = Boolean(
      chatData.type === 'discipline' || chatData.disciplineId || chatData.disciplineName
    );
    const isGroupChat = Boolean(chatData.isGroup || chatData.type === 'group' || members.length > 2);
    const chatLabel = String(
      chatData.disciplineName || chatData.name || chatData.title || ''
    ).trim();

    const title = isDisciplineChat
      ? `📚 ${chatLabel || 'Disciplina'} • ${String(senderName).slice(0, 36)}`
      : isGroupChat
      ? `👥 ${chatLabel || 'Grupo'} • ${String(senderName).slice(0, 36)}`
      : `💬 ${String(senderName).slice(0, 42)} • Privado`;

    const contextLabel = isDisciplineChat
      ? `Disciplina: ${chatLabel || 'Turma'}`
      : isGroupChat
      ? `Grupo: ${chatLabel || 'Conversa em grupo'}`
      : 'Mensagem privada';

    // Monta prévia rica do conteúdo (texto, imagem, áudio ou arquivo)
    const rawText = typeof msg?.text === 'string' ? msg.text.trim() : '';
    const richPreview = rawText
      ? `"${rawText.slice(0, 120)}${rawText.length > 120 ? '...' : ''}"`
      : msg?.imageUrl || msg?.type === 'image'
      ? '🖼️ Enviou uma foto'
      : msg?.audioUrl || msg?.type === 'audio'
      ? '🎙️ Enviou uma mensagem de voz'
      : msg?.fileUrl || msg?.fileName
      ? `📎 Enviou um arquivo${msg?.fileName ? `: ${String(msg.fileName).slice(0, 40)}` : ''}`
      : 'Nova mensagem recebida.';

    const globalCfg = await loadGlobalPushConfig();

    await Promise.all(
      recipients.map(async (recipientUid) => {
        const recSnap = await db.doc(`users/${recipientUid}`).get();
        // Prévia habilitada por padrão (usuário pode desativar em Configurações se desejar modo privado)
        const showPreview =
          recSnap.data()?.notificationPreferences?.showSensitivePreview !== false;
        const body = showPreview ? richPreview : globalCfg.templates.chatPrivateBody;

        const notifRef = await db.collection('notifications').add({
          userId: recipientUid,
          type: 'academic',
          title,
          desc: body,
          avatar: senderAvatar,
          isRead: false,
          skipPush: true,
          metadata: {
            category: 'chat',
            chatId,
            contextLabel,
            route: '/mensagens',
          },
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });

        await dispatchPushToUser({
          recipientUid,
          category: 'chat',
          title,
          body,
          route: '/mensagens',
          iconUrl: senderAvatar,
          contextLabel,
          idempotencyKey: `chat_${messageId}_${recipientUid}`,
          notificationId: notifRef.id,
          tag: `chat_${chatId}`,
          chatId,
        });
      })
    );
    return { processedRecipients: recipients.length };
  });

/**
 * 3. Executor agendado de lembretes (executa a cada 5 minutos via Cloud Scheduler).
 * Processa lembretes pendentes cujo horário chegou, evitando duplicatas e ignorando concluídos/cancelados.
 */
export const processDueReminders = functions.pubsub
  .schedule('every 5 minutes')
  .timeZone('America/Sao_Paulo')
  .onRun(async () => {
    const nowMs = Date.now();
    // Usa índice simples em dueAtMs (evita erro FAILED_PRECONDITION de índice composto) e filtra pushSent em memória
    const dueSnap = await db
      .collection('reminders')
      .where('dueAtMs', '<=', nowMs)
      .limit(100)
      .get();

    if (dueSnap.empty) return null;

    let sent = 0;
    for (const rDoc of dueSnap.docs) {
      const r = rDoc.data();
      if (r?.pushSent === true) continue;
      if (!r?.userId || r.completed === true || r.status === 'cancelled') {
        await rDoc.ref.update({ pushSent: true }).catch(() => {});
        continue;
      }

      // Marca como processado antes de enviar para garantir deduplicação
      await rDoc.ref.update({
        pushSent: true,
        pushSentAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      const title = `Lembrete: ${String(r.title || 'Atividade agendada').slice(0, 80)}`;
      const desc = String(r.text || 'Seu lembrete programado no THOTH chegou.').slice(0, 160);

      const notifRef = await db.collection('notifications').add({
        userId: String(r.userId),
        type: 'reminder',
        title,
        desc,
        isRead: false,
        skipPush: true,
        metadata: { reminderId: rDoc.id, route: '/home' },
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
      });

      await dispatchPushToUser({
        recipientUid: String(r.userId),
        category: 'reminder',
        title,
        body: desc,
        route: '/home',
        idempotencyKey: `reminder_${rDoc.id}_${r.userId}`,
        notificationId: notifRef.id,
        tag: `reminder_${rDoc.id}`,
      });
      sent++;
    }

    return { processed: sent };
  });

/**
 * 4. Callable administrativo para Push de Teste Real Individual (CRM Geral).
 * - Exige autenticação + papel Admin validado no servidor
 * - Restrito a 1 destinatário individual autorizado (nunca disparo em massa)
 * - Aplica limite de taxa por hora e grava trilha em pushTestLogs + adminAuditLogs
 */
export const sendAdminTestPush = functions.https.onCall(async (data, context) => {
  const callerUid = context.auth?.uid;
  if (!callerUid || !(await isCallerAdmin(callerUid))) {
    throw new functions.https.HttpsError('permission-denied', 'Acesso restrito a administradores.');
  }

  const targetUid = String(data?.targetUid || callerUid).trim();
  const category = mapTypeToCategory(data?.category || 'notice');
  const rawTitle = String(data?.title || 'Teste de Push THOTH').trim().slice(0, 80);
  const rawBody = String(data?.body || 'Verificação controlada do canal FCM no THOTH.').trim().slice(0, 160);
  const safeRoute = sanitizeRoute(data?.route || '/notificacoes');

  // Rate limit por hora para evitar abuso na central de testes
  const globalCfg = await loadGlobalPushConfig();
  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  const recentTestsSnap = await db
    .collection('pushTestLogs')
    .where('createdAtMs', '>=', oneHourAgo)
    .limit(globalCfg.maxTestPushesPerHour + 1)
    .get();

  if (recentTestsSnap.size >= globalCfg.maxTestPushesPerHour) {
    throw new functions.https.HttpsError(
      'resource-exhausted',
      `Limite de ${globalCfg.maxTestPushesPerHour} testes por hora atingido.`
    );
  }

  const testTitle = `[TESTE] ${rawTitle}`;
  const idempotencyKey = `test_${Date.now()}_${callerUid.slice(0, 8)}_${targetUid.slice(0, 8)}`;
  const callerAvatar = await resolveUserAvatarUrl(
    callerUid,
    typeof data?.iconUrl === 'string' ? data.iconUrl : ''
  );

  const result = await dispatchPushToUser({
    recipientUid: targetUid,
    category,
    title: testTitle,
    body: rawBody,
    route: safeRoute,
    iconUrl: callerAvatar,
    idempotencyKey,
    tag: `thoth-test-${category}-${Date.now()}`,
    bypassPreferences: Boolean(data?.bypassPreferences),
    forceSystemNotification: true,
  });

  await db.collection('pushTestLogs').add({
    adminUid: callerUid,
    targetUid,
    category,
    route: safeRoute,
    mode: 'real_test',
    status: result.status,
    acceptedCount: result.acceptedCount,
    failedCount: result.failedCount,
    prunedTokens: result.prunedTokens,
    correlationId: result.correlationId,
    environment: process.env.GCLOUD_PROJECT || 'firebase',
    createdAtMs: Date.now(),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await db.collection('adminAuditLogs').add({
    action: 'SEND_ADMIN_TEST_PUSH',
    targetCollection: 'pushTestLogs',
    targetId: result.correlationId,
    summary: `Push de teste [${category}] enviado para UID ${targetUid} (status: ${result.status}, aceitos pelo FCM: ${result.acceptedCount})`,
    adminUid: callerUid,
    createdAt: Date.now(),
  });

  return result;
});

/**
 * 5. Callable administrativo de Diagnóstico do Servidor FCM (sem expor segredos).
 */
export const getPushSystemDiagnostics = functions.https.onCall(async (_data, context) => {
  const callerUid = context.auth?.uid;
  if (!callerUid || !(await isCallerAdmin(callerUid))) {
    throw new functions.https.HttpsError('permission-denied', 'Acesso restrito a administradores.');
  }

  const globalCfg = await loadGlobalPushConfig();
  const adminDevices = await collectActiveTokensForUser(callerUid);

  return {
    fcmAdminSdkReady: true,
    projectId: process.env.GCLOUD_PROJECT || admin.app().options.projectId || 'configured',
    globalConfig: globalCfg,
    schedulerConfigured: 'processDueReminders (every 5 minutes)',
    callerActiveDevicesCount: adminDevices.tokens.length,
    checkedAt: Date.now(),
  };
});
