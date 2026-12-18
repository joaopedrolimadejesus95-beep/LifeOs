// Supabase Edge Function: enviar-resumo-email
// Deploy: supabase functions deploy enviar-resumo-email
// Segredo necessário: supabase secrets set RESEND_API_KEY=re_...

import { exigirUsuarioAutenticado } from '../_shared/auth.ts';

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type BlocoResumo = {
  titulo: string;
  inicio?: string | null;
  duracao_min: number;
};

type PayloadEmail = {
  para: string;
  nome?: string;
  tipo: 'diario' | 'semanal' | 'codigo';
  codigo?: string;
  modo?: string;
  trabalhoResumo?: string;
  blocos?: BlocoResumo[];
  sequenciaDias?: number;
  diasMantidosSemana?: number;
};

function montarHtmlCodigo(p: PayloadEmail): string {
  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#0B0D11;padding:24px;">
    <div style="max-width:440px;margin:0 auto;background:#14171F;border:1px solid #232836;border-radius:16px;padding:24px;color:#F4F6FA;">
      <p style="margin:0 0 6px;color:#8B93A7;font-size:12px;">LIFEOS · VERIFICAÇÃO DE E-MAIL</p>
      <h1 style="margin:0 0 12px;font-size:20px;">Seu código de acesso</h1>
      <p style="margin:0 0 16px;color:#8B93A7;font-size:14px;">Use o código abaixo para confirmar seu e-mail no LifeOs (válido por 10 minutos):</p>
      <div style="background:#0B0D11;border:1px solid #232836;border-radius:12px;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#637BFF;">
        ${escaparHtml(p.codigo ?? '000000')}
      </div>
    </div>
  </div>`;
}

function montarHtmlDiario(p: PayloadEmail): string {
  const itens = (p.blocos ?? [])
    .map(
      (b) =>
        `<li style="margin:8px 0;color:#1B1D22;"><strong>${b.inicio ? `${escaparHtml(b.inicio)} · ` : ''}${escaparHtml(b.titulo)}</strong> <span style="color:#6B6F78;">(${Number(b.duracao_min) || 0} min)</span></li>`
    )
    .join('');

  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#F7F6F2;padding:24px;">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;padding:24px;">
      <p style="margin:0 0 4px;color:#6B6F78;font-size:13px;">LIFEOS · BRIEFING DIÁRIO</p>
      <h1 style="margin:0 0 12px;color:#1B1D22;font-size:22px;">Bom dia${p.nome ? `, ${escaparHtml(p.nome)}` : ''}!</h1>
      <p style="margin:0 0 16px;color:#6B6F78;font-size:14px;">${escaparHtml(p.trabalhoResumo ?? 'Dia pronto para começar.')} · Modo sugerido: <strong>${escaparHtml(p.modo ?? 'Padrão')}</strong></p>
      <div style="background:#F7F6F2;border-radius:12px;padding:16px;margin-bottom:16px;">
        <p style="margin:0 0 8px;font-weight:700;color:#1B1D22;font-size:14px;">Seus blocos de hoje</p>
        <ul style="margin:0;padding-left:18px;">${itens || '<li style="color:#6B6F78;">Nenhum bloco pendente.</li>'}</ul>
      </div>
      <p style="margin:0 0 16px;color:#6B6F78;font-size:13px;">🔥 Sequência ativa: <strong>${Number(p.sequenciaDias) || 0} dia(s)</strong></p>
      <a href="lifeos://" style="display:inline-block;background:#4F6BED;color:#FFFFFF;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600;font-size:14px;">Ajustar dia no LifeOs</a>
    </div>
  </div>`;
}

function montarHtmlSemanal(p: PayloadEmail): string {
  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#F7F6F2;padding:24px;">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;padding:24px;">
      <p style="margin:0 0 4px;color:#6B6F78;font-size:13px;">LIFEOS · RESUMO DA SEMANA</p>
      <h1 style="margin:0 0 12px;color:#1B1D22;font-size:22px;">Sua semana em retrospectiva</h1>
      <p style="margin:0 0 16px;color:#1B1D22;font-size:15px;">Você manteve o ritmo em <strong>${Number(p.diasMantidosSemana) || 0} de 7 dias</strong> desta semana e está com sequência de <strong>${Number(p.sequenciaDias) || 0} dia(s)</strong>.</p>
      <p style="margin:0;color:#6B6F78;font-size:14px;">Lembre-se: dias cansativos no modo reduzido ou descanso planejado também são vitórias.</p>
    </div>
  </div>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const usuario = await exigirUsuarioAutenticado(req);
  if (!usuario) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (!resendKey) {
      return new Response(JSON.stringify({ error: 'RESEND_API_KEY não configurada' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = (await req.json()) as PayloadEmail;
    const destino = (payload.para ?? '').trim().toLowerCase();
    // Impede relay de e-mail para terceiros: só envia para o e-mail da conta autenticada
    if (!usuario.email || destino !== usuario.email.toLowerCase()) {
      return new Response(JSON.stringify({ error: 'Você só pode enviar resumos para o e-mail da sua própria conta.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const html =
      payload.tipo === 'codigo'
        ? montarHtmlCodigo(payload)
        : payload.tipo === 'semanal'
          ? montarHtmlSemanal(payload)
          : montarHtmlDiario(payload);
    const subjectBruto =
      payload.tipo === 'codigo'
        ? `LifeOs: seu código é ${payload.codigo ?? ''}`
        : payload.tipo === 'semanal'
          ? 'LifeOs: sua semana em resumo'
          : 'LifeOs: seu briefing de hoje';
    const subject = subjectBruto.replace(/[\r\n]+/g, ' ').slice(0, 120);

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'LifeOs <onboarding@resend.dev>',
        to: [destino],
        subject,
        html,
      }),
    });

    const body = await res.json();
    return new Response(JSON.stringify(body), {
      status: res.ok ? 200 : 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
