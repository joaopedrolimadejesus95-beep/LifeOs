# LifeOs

Aplicativo mobile (**Android / Web**, com configuração preparada para **iOS**) de rotina adaptativa focado em quem trabalha, estuda e treina: a agenda do dia se ajusta automaticamente ao seu turno de trabalho, deslocamento e nível de energia.

## Principais funcionalidades

- **Rotina adaptativa por energia (`Hoje`):** gera até 3 blocos prioritários por dia nos modos **Padrão**, **Reduzido** ou **Sobrevivência**, com opções rápidas de **Saí agora**, **Dia caótico** (micro-passo de até 10 min) e **Descanso**.
- **Cadastro e ajustes por conversa (`Conversar`):** assistente com **Gemini IA** + trava de cota, cache curto e *circuit-breaker* (`src/lib/travaIa.ts`), com **LLM local limitada** (`src/lib/llmLocalLimitada.ts`) para responder e editar a rotina mesmo offline ou quando a API estiver indisponível.
- **Planejamento semanal e entregas (`Semana`):** horários de trabalho, dias pesados, treinos (versão completa e *express*), matérias e entregas manuais ou importadas.
- **Integrações acadêmicas e música (`Integrações` e `Foco`):**
  - **Moodle** e **Google Classroom** via link de calendário iCal (`.ics`) com passo a passo guiado na tela;
  - **Spotify** (OAuth PKCE) para abrir ou sugerir playlists alinhadas a estudo/treino e ao gosto do usuário;
  - **Resumo por e-mail** (diário/semanal via Resend + Supabase Edge Function).
- **Evolução e Retrospectiva (`Progresso` e `Retrospectiva`):** barras de XP (**Foco**, **Corpo**, **Consistência**), sequência de dias, selos e retrospectiva semanal/mensal em formato compartilhável para Stories/WhatsApp.
- **Conta, Perfil, Aparência e LGPD:** login por e-mail/código, Google OAuth via Supabase ou **Explorar sem cadastro** (offline local), foto de perfil (galeria/câmera ou avatar), tema **Escuro / Claro / Auto**, exportação e revogação de consentimento LGPD.

## Stack

- **App:** Expo SDK 58 (`expo` `~58.1.4`) · React Native `0.88.2` · React 19 · TypeScript · Expo Router
- **Estado e dados:** Zustand · TanStack Query · AsyncStorage · Supabase (Auth + Postgres + Edge Functions)
- **IA e integrações:** Google Gemini (`@google/genai`) · Spotify Web API · iCal (`.ics`) · Resend

## Rodar e testar localmente

```bash
npm install
npm test              # 64 testes unitários em 17 suítes (node --test)
npx tsc --noEmit      # checagem de tipos TypeScript
npx expo lint         # linter Expo
npx expo start        # abre o dev server (Android / web com "w")
```

Sem configurar chaves em nuvem, toque em **"Explorar sem cadastro"** na tela de login para usar tudo localmente no aparelho.

## Variáveis de ambiente (`.env`)

Copie `.env.example` para `.env` e preencha conforme o que for usar:

```env
EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-publica
EXPO_PUBLIC_SPOTIFY_CLIENT_ID=
EXPO_PUBLIC_GEMINI_API_KEY=
```

> **Nota:** em distribuição pública, prefira manter a chave `GEMINI_API_KEY` apenas nos *Secrets* da Edge Function `chat-rotina` no Supabase.

## Configurar o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, execute as migrations em ordem:
   - `supabase/migrations/0001_esquema_inicial.sql`
   - `supabase/migrations/0002_indices_eficiencia.sql`
   - `supabase/migrations/0003_sync_completo.sql`
3. **Authentication → Providers:** habilite **Google** (opcional) e cadastre em **URL Configuration → Redirect URLs**:
   - Mobile / APK: `lifeos://auth`
   - Web local: `http://localhost:8081/auth` e `http://127.0.0.1:8081/auth`
4. **Spotify Developer Dashboard (opcional):** adicione `lifeos://spotify` (e a URL web `/spotify` se usar no navegador) em *Redirect URIs*.
5. **Edge Functions (opcional):** faça o deploy de `chat-rotina`, `sincronizar-integracoes` e `enviar-resumo-email`, configurando os segredos `GEMINI_API_KEY` e `RESEND_API_KEY` no projeto Supabase.

## Gerar APK Android (EAS Build)

O projeto usa `eas.json` com perfil `preview` (`.apk` direto para instalação interna) e `production` (`.aab` para Google Play):

```bash
npx eas-cli@latest login
npx eas-cli@latest env:push --environment preview --path .env --force
npx eas-cli@latest build --platform android --profile preview --wait
```

Para build de produção na Play Store:

```bash
npx eas-cli@latest build --platform android --profile production
```

## Estrutura do projeto

```text
assets/images/          ícone principal (Órbita Möbius), Adaptive/Monochrome Android, splash e favicon
src/
  app/
    (tabs)/
      index.tsx         Hoje (timeline do dia, energia, modos adaptativos)
      chat.tsx          Conversar (assistente IA Gemini + fallback local)
      semana.tsx        Semana (trabalho, treinos, matérias e entregas)
      progresso.tsx     Progresso (níveis, barras de XP, sequência e selos)
      configuracoes.tsx Ajustes (tema Claro/Escuro/Auto, perfil, LGPD e conta)
    auth.tsx            callback OAuth Google / Supabase (`lifeos://auth`)
    cadastro-inicial.tsx onboarding guiado + aceite LGPD
    foco.tsx            Modo Foco (timer, trilha Spotify e nota do bloco)
    integracoes.tsx     setup guiado Moodle/Classroom (.ics), Spotify e e-mail
    login.tsx           autenticação e entrada offline
    perfil.tsx          edição de perfil e foto (`expo-image-picker`)
    retrospectiva.tsx   cards compartilháveis estilo Wrapped
    spotify.tsx         callback OAuth Spotify (`lifeos://spotify`)
  components/           componentes de UI, abas nativas, avatar e modal LGPD
  constants/            tokens de tema Claro/Escuro, tipografia e espaçamentos
  hooks/                `use-theme.ts` e `use-color-scheme`
  lib/                  `motor.ts`, `evolucao.ts`, `retrospectiva.ts`, `ical.ts`,
                        `geminiChat.ts`, `interpretadorChat.ts`, `llmLocalLimitada.ts`,
                        `travaIa.ts`, `spotify.ts`, `spotifyAuth.ts`, `supabase.ts`,
                        `syncSupabase.ts`, `bootstrapAuth.ts`, `bancoLocal.ts`,
                        `fotoPerfil.ts`, `lgpd.ts`, `notificacoes.ts`
  stores/               Zustand (`auth.ts`, `rotina.ts`, `tema.ts`)
  types/                tipos de domínio (`dominio.ts`)
supabase/
  migrations/           `0001_esquema_inicial.sql`, `0002_indices_eficiencia.sql`, `0003_sync_completo.sql`
  functions/            `chat-rotina`, `enviar-resumo-email`, `sincronizar-integracoes`, `_shared/auth.ts`
tests/                  suíte `node --test` (17 suítes, 64 testes unitários)
```
