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

/**
 * Faz o parse de um feed .ics (Moodle, Google Calendar, Classroom)
 * retornando eventos futuros ou do dia.
 */
export function parsearIcal(conteudo: string): EventoIcal[] {
  // Desdobra linhas continuadas (RFC 5545: CRLF + espaço/tab)
  const desdobrado = conteudo.replace(/\r?\n[ \t]/g, '');
  const linhas = desdobrado.split(/\r?\n/);

  const eventos: EventoIcal[] = [];
  let atual: Partial<EventoIcal> | null = null;

  for (const linha of linhas) {
    if (linha === 'BEGIN:VEVENT') {
      atual = {};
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
      continue;
    }
    if (!atual) continue;

    if (linha.startsWith('UID:')) atual.uid = linha.slice(4).trim();
    else if (linha.startsWith('SUMMARY')) atual.titulo = linha.replace(/^SUMMARY[^:]*:/, '').trim();
    else if (linha.startsWith('DTSTART')) atual.inicioISO = parseDataIcal(linha) ?? undefined;
    else if (linha.startsWith('DTEND')) atual.fimISO = parseDataIcal(linha) ?? undefined;
  }

  return eventos;
}

export async function importarIcalPorUrl(url: string): Promise<EventoIcal[]> {
  const res = await fetch(url.trim());
  if (!res.ok) throw new Error(`Erro ao baixar calendário (${res.status})`);
  const texto = await res.text();
  if (!texto.includes('BEGIN:VCALENDAR')) {
    throw new Error('O link informado não retornou um calendário .ics válido.');
  }
  return parsearIcal(texto);
}
