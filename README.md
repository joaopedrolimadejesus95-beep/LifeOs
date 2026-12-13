# Ritmo

App mobile de rotina adaptativa: estudos e treinos que se ajustam ao trabalho e à energia do dia.
Plano completo: veja `plano_app_rotina.md` (artefato da conversa).

## Stack
Expo (React Native + TypeScript) · Expo Router · Zustand · TanStack Query · Supabase · (futuro) Gemini API, Resend, Spotify, Health Connect

## Rodar
```bash
npm install
npx expo start        # abra no Expo Go (Android/iOS) ou pressione "w" para web
```
Sem Supabase configurado, use **"Explorar sem conta (demonstração)"** na tela de login.

## Configurar o Supabase
1. Crie um projeto em https://supabase.com (plano gratuito).
2. **SQL Editor** → cole e rode `supabase/migrations/0001_esquema_inicial.sql`.
3. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API).
4. **Login com Google:** Authentication → Providers → Google (Client ID/Secret do Google Cloud Console).
   Em Authentication → URL Configuration, adicione `ritmo://**` às *Redirect URLs*
   (no Expo Go adicione também `exp://**`).

## Estrutura
```
src/app/            telas (Expo Router)
  (tabs)/           Hoje · Conversar · Semana · Progresso
  foco.tsx          tela de Foco (modal, timer calmo)
  login.tsx
src/components/     Tela, Cartao, Botao, abas
src/stores/auth.ts  sessão / login com Google / modo demo
src/lib/supabase.ts cliente Supabase
src/types/          tipos de domínio
supabase/migrations esquema do banco com RLS
```

## Fases
- [x] Fase 0 — Fundação
- [ ] Fase 1 — Núcleo da rotina
- [ ] Fase 2 — Chat com IA
- [ ] Fase 3 — Evolução
- [ ] Fase 4 — Moodle, Classroom, Calendar
- [ ] Fase 5 — Spotify e Saúde
- [ ] Fase 6 — E-mails
- [ ] Fase 7 — Polimento
