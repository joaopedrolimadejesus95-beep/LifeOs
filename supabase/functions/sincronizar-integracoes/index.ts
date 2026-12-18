// Supabase Edge Function: sincronizar-integracoes
// Deploy: supabase functions deploy sincronizar-integracoes
// Sincroniza Moodle (.ics ou REST), Google Classroom e Google Calendar.

import { exigirUsuarioAutenticado } from '../_shared/auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type EntregaSync = {
  titulo: string;
  prazo: string;
  origem: 'moodle' | 'classroom';
  id_externo: string;
};

async function buscarMoodleRest(baseUrl: string, token: string): Promise<EntregaSync[]> {
  const url = `${baseUrl.replace(/\/$/, '')}/webservice/rest/server.php?wstoken=${encodeURIComponent(token)}&wsfunction=core_calendar_get_calendar_events&moodlewsrestformat=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Moodle REST retornou ${res.status}`);
  const data = await res.json();
  const eventos = Array.isArray(data?.events) ? data.events : [];
  return eventos
    .filter((e: { timestart?: number }) => (e.timestart ?? 0) * 1000 >= Date.now() - 86400000)
    .map((e: { id: number; name: string; timestart: number }) => ({
      titulo: e.name,
      prazo: new Date(e.timestart * 1000).toISOString(),
      origem: 'moodle' as const,
      id_externo: String(e.id),
    }));
}

async function buscarGoogleClassroom(accessToken: string): Promise<EntregaSync[]> {
  const cursosRes = await fetch('https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!cursosRes.ok) throw new Error(`Classroom retornou ${cursosRes.status}`);
  const { courses = [] } = await cursosRes.json();

  const entregas: EntregaSync[] = [];
  for (const curso of courses.slice(0, 8)) {
    const cwRes = await fetch(
      `https://classroom.googleapis.com/v1/courses/${curso.id}/courseWork?orderBy=dueDate%20asc`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!cwRes.ok) continue;
    const { courseWork = [] } = await cwRes.json();
    for (const cw of courseWork) {
      if (!cw.dueDate) continue;
      const { year, month, day } = cw.dueDate;
      const hours = cw.dueTime?.hours ?? 23;
      const minutes = cw.dueTime?.minutes ?? 59;
      const prazo = new Date(Date.UTC(year, month - 1, day, hours, minutes)).toISOString();
      entregas.push({
        titulo: `${curso.name}: ${cw.title}`,
        prazo,
        origem: 'classroom',
        id_externo: `${curso.id}_${cw.id}`,
      });
    }
  }
  return entregas;
}

async function buscarGoogleCalendarHoje(accessToken: string): Promise<{ inicio: string; fim: string; titulo: string }[]> {
  const hoje = new Date();
  const inicioDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 0, 0, 0).toISOString();
  const fimDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 23, 59, 59).toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&timeMin=${encodeURIComponent(inicioDia)}&timeMax=${encodeURIComponent(fimDia)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`Google Calendar retornou ${res.status}`);
  const { items = [] } = await res.json();
  return items
    .filter((i: { start?: { dateTime?: string } }) => Boolean(i.start?.dateTime))
    .map((i: { summary?: string; start: { dateTime: string }; end?: { dateTime?: string } }) => ({
      titulo: i.summary ?? 'Compromisso',
      inicio: i.start.dateTime,
      fim: i.end?.dateTime ?? i.start.dateTime,
    }));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const usuarioId = await exigirUsuarioAutenticado(req);
  if (!usuarioId) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const { moodleUrl, moodleToken, googleAccessToken } = await req.json();
    const entregas: EntregaSync[] = [];
    let eventosCalendario: { inicio: string; fim: string; titulo: string }[] = [];

    if (moodleUrl && moodleToken) {
      entregas.push(...(await buscarMoodleRest(moodleUrl, moodleToken)));
    }
    if (googleAccessToken) {
      entregas.push(...(await buscarGoogleClassroom(googleAccessToken)));
      eventosCalendario = await buscarGoogleCalendarHoje(googleAccessToken);
    }

    return new Response(JSON.stringify({ entregas, eventosCalendario }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
