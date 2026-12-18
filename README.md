# LifeOs

App mobile (Android) de rotina adaptativa: estudos (Moodle & Google Classroom) e treinos que se ajustam ao trabalho e à energia do dia.

## Stack
Expo (React Native + TypeScript) · Expo Router · Zustand · TanStack Query · Supabase · Gemini API · Resend · Spotify

## Rodar e testar
```bash
npm install
npm test              # 28 testes unitários (motor, evolução, iCal, chat)
npx tsc --noEmit      # checagem de tipos
npx expo start        # abra no Expo Go (Android) ou pressione "w" para web
```
Sem configurar conta na nuvem, use **"Explorar sem conta (demonstração)"** na tela de login — tudo funciona offline no aparelho.

## Gerar APK Android (EAS Build)
```bash
npx eas-cli@latest build --platform android --profile preview
```

## Configurar o Supabase (opcional para nuvem, IA e e-mails)
1. Crie um projeto em https://supabase.com (plano gratuito).
2. **SQL Editor** → cole e rode `supabase/migrations/0001_esquema_inicial.sql`.
3. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
4. **Login com Google:** Authentication → Providers → Google, e adicione `lifeos://**` às *Redirect URLs*.
5. **Edge Functions:** faça deploy de `chat-rotina`, `sincronizar-integracoes` e `enviar-resumo-email` e configure `GEMINI_API_KEY` e `RESEND_API_KEY` nos segredos do projeto.

## Estrutura
```
src/app/            telas (Expo Router)
  (tabs)/           Hoje · Conversar · Semana · Progresso
  foco.tsx          tela de Foco (timer calmo + Spotify + nota)
  integracoes.tsx   Moodle/Classroom (.ics), Spotify e resumo por e-mail
  login.tsx
src/lib/            motor.ts, evolucao.ts, ical.ts, interpretadorChat.ts, spotify.ts, syncSupabase.ts
src/stores/         auth.ts e rotina.ts
supabase/           schema SQL + Edge Functions
tests/              suíte de testes unitários (node --test)
```
