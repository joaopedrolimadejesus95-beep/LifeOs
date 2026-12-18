import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  detectarUrlMoodleExportacao,
  ehErroBloqueioNavegador,
  importarIcalPorUrl,
  parsearIcal,
  validarUrlIcalSegura,
} from '@/lib/ical';

describe('ical.ts', () => {
  it('faz parse de eventos válidos incluindo linhas dobradas e parâmetros', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev-1@moodle',
      'SUMMARY;LANGUAGE=pt-BR:Entrega de Banco de',
      '  Dados II',
      'DTSTART:20261220T235900Z',
      'DTEND:20261221T003000Z',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:Prova sem UID',
      'DTSTART;TZID=America/Sao_Paulo:20261222',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:Evento sem data válida',
      'DTSTART:invalido',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const eventos = parsearIcal(ics);
    assert.equal(eventos.length, 2);

    assert.equal(eventos[0].uid, 'ev-1@moodle');
    assert.equal(eventos[0].titulo, 'Entrega de Banco de Dados II');
    assert.equal(eventos[0].inicioISO, '2026-12-20T23:59:00.000Z');
    assert.equal(eventos[0].fimISO, '2026-12-21T00:30:00.000Z');

    assert.equal(eventos[1].titulo, 'Prova sem UID');
    assert.ok(eventos[1].uid.startsWith('Prova sem UID_'));
    assert.ok(!Number.isNaN(Date.parse(eventos[1].inicioISO)));
  });

  it('ignora VALARM e remove escapes de SUMMARY', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:ev-alarme',
      'SUMMARY:Entrega\\, parte 1\\nRevisar',
      'DTSTART:20261228T200000Z',
      'BEGIN:VALARM',
      'SUMMARY:Lembrete do alarme',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');

    const eventos = parsearIcal(ics);
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].titulo, 'Entrega, parte 1 Revisar');
  });

  it('importa iCal via URL e trata respostas inválidas', async () => {
    const fetchOriginal = globalThis.fetch;

    try {
      globalThis.fetch = (async () =>
        ({
          ok: true,
          status: 200,
          text: async () =>
            'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nSUMMARY:Teste\nDTSTART:20261225T100000Z\nEND:VEVENT\nEND:VCALENDAR',
        }) as Response) as typeof fetch;

      const eventos = await importarIcalPorUrl(' https://exemplo.com/cal.ics ');
      assert.equal(eventos.length, 1);
      assert.equal(eventos[0].titulo, 'Teste');

      globalThis.fetch = (async () =>
        ({ ok: false, status: 404, text: async () => '' }) as Response) as typeof fetch;
      await assert.rejects(
        () => importarIcalPorUrl('https://exemplo.com/404.ics'),
        /Não foi possível acessar o calendário \(código 404\)/
      );

      globalThis.fetch = (async () =>
        ({ ok: true, status: 200, text: async () => '<html>Não é ics</html>' }) as Response) as typeof fetch;
      await assert.rejects(
        () => importarIcalPorUrl('https://exemplo.com/html'),
        /não retornou um calendário \.ics válido/
      );

      assert.throws(() => validarUrlIcalSegura('http://moodle.edu/cal.ics'), /https:\/\//);
      assert.throws(() => validarUrlIcalSegura('https://localhost/cal.ics'), /não permitido/);
      assert.throws(() => validarUrlIcalSegura('https://169.254.169.254/meta'), /não permitido/);

      globalThis.fetch = (async () =>
        ({
          ok: true,
          status: 200,
          text: async () => 'A'.repeat(2_000_005),
        }) as Response) as typeof fetch;
      await assert.rejects(
        () => importarIcalPorUrl('https://exemplo.com/gigante.ics'),
        /muito grande/
      );
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });

  it('normaliza webcal:// e detecta página de exportação do Moodle', () => {
    assert.equal(
      validarUrlIcalSegura('webcal://calendar.google.com/calendar/ical/abc/basic.ics'),
      'https://calendar.google.com/calendar/ical/abc/basic.ics'
    );
    assert.equal(
      detectarUrlMoodleExportacao('https://ead.faculdade.edu.br/my/'),
      'https://ead.faculdade.edu.br/calendar/export.php'
    );
    assert.equal(
      detectarUrlMoodleExportacao('https://campus.edu.br/moodle/course/view.php?id=10'),
      'https://campus.edu.br/moodle/calendar/export.php'
    );
    assert.equal(
      detectarUrlMoodleExportacao('https://ead.faculdade.edu.br/calendar/export_execute.php?userid=1'),
      null
    );
    assert.equal(detectarUrlMoodleExportacao('https://classroom.google.com/u/0/h'), null);
    assert.equal(ehErroBloqueioNavegador(new TypeError('Failed to fetch')), true);
    assert.equal(ehErroBloqueioNavegador(new Error('Link inválido.')), false);
  });
});
