# Operação & Configuração — Notificações Push PWA (FCM) no THOTH

Este guia documenta a configuração segura do sistema de notificações Web Push (Firebase Cloud Messaging) para desenvolvimento, homologação e produção no THOTH.

## 1. Arquitetura Resumida
- **Service Worker único do PWA**: `vite-plugin-pwa` gera `dist/sw.js` importando `public/thoth-push-sw.js` via `workbox.importScripts`, preservando cache offline e `autoUpdate` sem workers conflitantes.
- **Payloads data-only**: o backend (`functions/src/index.ts`) envia mensagens FCM `data-only` via `admin.messaging().sendEachForMulticast`, evitando notificações duplicadas no navegador.
- **Privacidade por padrão**: mensagens de chat exibem texto genérico na tela bloqueada até que o usuário habilite explicitamente *Prévia de conteúdo sensível* em **Configurações**.
- **Desvinculação no logout**: ao sair da conta, o token/dispositivo atual é removido de `users/{uid}/pushDevices/{deviceId}` e `fcmTokens`.

## 2. Variáveis de Ambiente (Cliente Web)
Configure no provedor de hospedagem (ex.: Vercel) e no arquivo local `.env.local` (nunca commitar segredos):

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_VAPID_KEY=<chave-publica-web-push-gerada-no-firebase-console>
```

### Como gerar a chave VAPID pública
1. Acesse **Firebase Console → Project Settings → Cloud Messaging**.
2. Em **Web Push certificates**, clique em **Generate key pair**.
3. Copie a chave pública (`Key pair`) para `VITE_FIREBASE_VAPID_KEY`.

## 3. Backend Confiável (Cloud Functions + Cloud Scheduler)
As credenciais de serviço (`firebase-admin`) rodam exclusivamente no ambiente gerenciado do Firebase Functions — **nunca** no código do cliente nem no CRM.

Funções implementadas em `functions/src/index.ts`:
- `onNotificationCreated`: envia push para avisos, eventos, conexões, lembretes e atividades acadêmicas.
- `onChatMessageCreated`: valida membros da conversa, respeita silenciamento e privacidade e envia push agrupado por `chatId`.
- `processDueReminders`: executa a cada 5 minutos (`America/Sao_Paulo`) via Cloud Scheduler para processar lembretes vencidos sem duplicação.
- `sendAdminTestPush` (callable): restrita a administradores (validado no servidor), limitada por taxa horária e restrita a 1 destinatário individual com rótulo `[TESTE]`.
- `getPushSystemDiagnostics` (callable): retorna diagnóstico técnico do servidor sem expor segredos.

### Comandos de implantação
```bash
# 1. Regras de segurança do Firestore
npx firebase-tools deploy --only firestore:rules --project thothv0001-4

# 2. Compilar e implantar Cloud Functions (requer plano Blaze habilitado no projeto Firebase)
cd functions
npm install
npm run build
npx firebase-tools deploy --only functions --project thothv0001-4
```

## 4. Como testar localmente
```bash
# Testes automatizados (sem envio de push real)
npm test

# Build de produção (gera dist/sw.js com importScripts['/thoth-push-sw.js'])
npm run build
```

## 5. Requisitos de Dispositivo & Limitações Conhecidas
- **iOS / iPadOS**: Web Push só é suportado no Safari 16.4+ quando o THOTH está instalado na Tela de Início (*Compartilhar → Adicionar à Tela de Início*). O app detecta essa condição e orienta o usuário.
- **Contexto seguro**: Web Push exige HTTPS (ou `localhost` em desenvolvimento).
- **Plano Firebase**: Cloud Functions e Cloud Scheduler (`processDueReminders`) exigem o plano **Blaze** ativo no projeto Firebase `thothv0001-4`.
