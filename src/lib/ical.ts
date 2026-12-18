export type EventoIcal = {
  uid: string;
  titulo: string;
  inicioISO: string;
  fimISO?: string;
};

function dataValidaUTC(ano: number, mes: number, dia: number, h: number, min: number, s: number): boolean {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || h < 0 || h > 23 || min < 0 || min > 59 || s < 0 || s > 59) {
    return false;
  }
  const chk = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    chk.getUTCFullYear() === ano &&
    chk.getUTCMonth() === mes - 1 &&
    chk.getUTCDate() === dia
  );
}

function isoEmFusoIana(
  ano: number,
  mes: number,
  dia: number,
  h: number,
  min: number,
  s: number,
  timeZone: string
): string | null {
  try {
    const chuteUtc = Date.UTC(ano, mes - 1, dia, h, min, s);
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(chuteUtc)).map((p) => [p.type, p.value])
    );
    const fh = Number(parts.hour === '24' ? '0' : parts.hour);
    const naZonaMs = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      fh,
      Number(parts.minute),
      Number(parts.second)
    );
    const offsetMs = naZonaMs - chuteUtc;
    return new Date(chuteUtc - offsetMs).toISOString();
  } catch {
    return null;
  }
}

function parseDataIcal(valor: string): string | null {
  const bruto = valor.trim();
  const tzidMatch = bruto.match(/;TZID=([^;:]+)/i);
  const tzid = tzidMatch ? tzidMatch[1].replace(/^"|"$/g, '').trim() : undefined;
  const limpo = bruto.replace(/^.*:/, '');
  // Formatos comuns: 20261215T235900Z ou 20261215T235900 ou 20261215
  const m = limpo.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, anoStr, mesStr, diaStr, hStr = '23', minStr = '59', sStr = '00', utc] = m;
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);
  const h = Number(hStr);
  const min = Number(minStr);
  const s = Number(sStr);
  if (!dataValidaUTC(ano, mes, dia, h, min, s)) return null;

  if (utc === 'Z' || (tzid && /^(UTC|Etc\/UTC|GMT)$/i.test(tzid))) {
    return new Date(Date.UTC(ano, mes - 1, dia, h, min, s)).toISOString();
  }
  if (tzid) {
    const comFuso = isoEmFusoIana(ano, mes, dia, h, min, s, tzid);
    if (comFuso) return comFuso;
  }

  const iso = `${anoStr}-${mesStr}-${diaStr}T${hStr}:${minStr}:${sStr}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function limparTextoIcal(valor: string): string {
  return valor
    .replace(/\\([nN,;\\])/g, (_, ch: string) => (ch === 'n' || ch === 'N' ? ' ' : ch))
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
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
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
