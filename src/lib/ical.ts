export type EventoIcal = {
  uid: string;
  titulo: string;
  inicioISO: string;
  fimISO?: string;
};

function parseDataIcal(valor: string): string | null {
  const limpo = valor.trim().replace(/^.*:/, '');
  // Formatos comuns: 20261215T235900Z ou 20261215T235900 ou 20261215
  const m = limpo.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
  if (!m) return null;
  const [, ano, mes, dia, h = '23', min = '59', s = '00', utc] = m;
  const iso = `${ano}-${mes}-${dia}T${h}:${min}:${s}${utc ? 'Z' : ''}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function limparTextoIcal(valor: string): string {
  return valor
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

/**
 * Faz o parse de um feed .ics (Moodle, Google Calendar, Classroom)
 * ignorando subcomponentes VALARM e retornando eventos válidos.
 */
export function parsearIcal(conteudo: string): EventoIcal[] {
  // Desdobra linhas continuadas (RFC 5545: CRLF + espaço/tab)
  const desdobrado = conteudo.replace(/\r?\n[ \t]/g, '');
  const linhas = desdobrado.split(/\r?\n/);

  const eventos: EventoIcal[] = [];
  let atual: Partial<EventoIcal> | null = null;
  let dentroAlarme = false;

  for (const linha of linhas) {
    if (linha === 'BEGIN:VEVENT') {
      atual = {};
      dentroAlarme = false;
      continue;
    }
    if (linha === 'END:VEVENT') {
      if (atual?.titulo && atual?.inicioISO) {
        eventos.push({
          uid: atual.uid || `${atual.titulo}_${atual.inicioISO}`,
          titulo: atual.titulo,
          inicioISO: atual.inicioISO,
          fimISO: atual.fimISO,
        });
      }
      atual = null;
      dentroAlarme = false;
      continue;
    }
    if (!atual) continue;

    if (linha === 'BEGIN:VALARM') {
      dentroAlarme = true;
      continue;
    }
    if (linha === 'END:VALARM') {
      dentroAlarme = false;
      continue;
    }
    if (dentroAlarme) continue;

    if (linha.startsWith('UID:')) atual.uid = linha.slice(4).trim();
    else if (linha.startsWith('SUMMARY')) {
      atual.titulo = limparTextoIcal(linha.replace(/^SUMMARY[^:]*:/, ''));
    } else if (linha.startsWith('DTSTART')) atual.inicioISO = parseDataIcal(linha) ?? undefined;
    else if (linha.startsWith('DTEND')) atual.fimISO = parseDataIcal(linha) ?? undefined;
  }

  return eventos;
}

const MAX_ICAL_CHARS = 2_000_000; // ~2 MB

export function normalizarUrlIcal(rawUrl: string): string {
  const limpa = rawUrl.trim();
  if (/^webcal:\/\//i.test(limpa)) {
    return `https://${limpa.slice('webcal://'.length)}`;
  }
  return limpa;
}

/**
 * Quando o usuário cola apenas a URL inicial do Moodle (ex.: https://ead.faculdade.edu.br/my/),
 * retorna a página direta de exportação do calendário para abrir em 1 toque.
 */
export function detectarUrlMoodleExportacao(rawUrl: string): string | null {
  try {
    const segura = validarUrlIcalSegura(rawUrl);
    const parsed = new URL(segura);
    const lower = segura.toLowerCase();
    if (
      lower.includes('export_execute.php') ||
      lower.includes('.ics') ||
      lower.includes('calendar/ical') ||
      parsed.hostname.toLowerCase().includes('google.com')
    ) {
      return null;
    }
    const baseSubdir = parsed.pathname.match(/^(\/moodle)(?:\/|$)/i)?.[1] ?? '';
    return `${parsed.origin}${baseSubdir}/calendar/export.php`;
  } catch {
    return null;
  }
}

export function ehErroBloqueioNavegador(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /failed to fetch|networkerror|load failed|cors/i.test(err.message);
}

export function validarUrlIcalSegura(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(normalizarUrlIcal(rawUrl));
  } catch {
    throw new Error('Link inválido.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Use um link seguro começando com https://.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Endereço de rede local não permitido.');
  }
  return parsed.toString();
}

export async function importarIcalPorUrl(url: string): Promise<EventoIcal[]> {
  const urlSegura = validarUrlIcalSegura(url);
  const res = await fetch(urlSegura, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Não foi possível acessar o calendário (código ${res.status}).`);
  const texto = await res.text();
  if (texto.length > MAX_ICAL_CHARS) {
    throw new Error('Arquivo de calendário muito grande (limite de 2 MB).');
  }
  if (!texto.includes('BEGIN:VCALENDAR')) {
    throw new Error('O endereço informado não retornou um calendário .ics válido.');
  }
  return parsearIcal(texto);
}
