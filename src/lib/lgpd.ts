import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const VERSAO_TERMOS_LGPD = '2026-12-v1';
const CHAVE_LGPD = 'lifeos_lgpd_consentimento_v1';

export type ConsentimentoLgpd = {
  aceito: boolean;
  versao: string;
  aceitoEm: string;
  autorizouIa: boolean;
};

export type SecaoTermo = {
  titulo: string;
  conteudo: string;
};

export const SECOES_TERMOS_LGPD: SecaoTermo[] = [
  {
    titulo: '1. Finalidade e dados tratados',
    conteudo:
      'O LifeOs utiliza seu nome, e-mail, horários de trabalho, treinos, matérias, entregas, preferências, gosto musical e registros de progresso exclusivamente para organizar sua rotina adaptativa diária e gerar métricas pessoais.',
  },
  {
    titulo: '2. Base legal e uso de Inteligência Artificial (LGPD)',
    conteudo:
      'O tratamento ocorre para execução do aplicativo e mediante seu consentimento (art. 7º da Lei nº 13.709/2018). Quando a opção de assistente IA está autorizada, o contexto da sua rotina é enviado ao modelo Gemini apenas para responder seus pedidos e sugerir ações antes de salvar. Você pode desligar a IA a qualquer momento em Ajustes.',
  },
  {
    titulo: '3. Armazenamento e integrações opcionais',
    conteudo:
      'Seus dados ficam armazenados localmente no dispositivo e, quando conectado à nuvem, no banco Supabase protegido por políticas individuais por usuário (RLS). Integrações como Spotify e Moodle/Classroom só ocorrem quando você conecta ou informa o link.',
  },
  {
    titulo: '4. Seus direitos como titular (art. 18)',
    conteudo:
      'Você pode consultar, corrigir, exportar seus dados em formato JSON ou solicitar a exclusão e revogação do consentimento a qualquer momento na aba Ajustes.',
  },
];

async function lerBruto(chave: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return localStorage.getItem(chave);
    return await AsyncStorage.getItem(chave);
  } catch {
    return null;
  }
}

async function gravarBruto(chave: string, valor: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (valor === null) localStorage.removeItem(chave);
      else localStorage.setItem(chave, valor);
      return;
    }
    if (valor === null) await AsyncStorage.removeItem(chave);
    else await AsyncStorage.setItem(chave, valor);
  } catch {
    // ignora falha de storage
  }
}

export async function lerConsentimentoLgpd(): Promise<ConsentimentoLgpd | null> {
  const bruto = await lerBruto(CHAVE_LGPD);
  if (!bruto) return null;
  try {
    const parsed = JSON.parse(bruto) as ConsentimentoLgpd;
    if (!parsed || typeof parsed.aceito !== 'boolean') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function salvarConsentimentoLgpd(autorizouIa = true): Promise<ConsentimentoLgpd> {
  const registro: ConsentimentoLgpd = {
    aceito: true,
    versao: VERSAO_TERMOS_LGPD,
    aceitoEm: new Date().toISOString(),
    autorizouIa,
  };
  await gravarBruto(CHAVE_LGPD, JSON.stringify(registro));
  return registro;
}

export async function atualizarAutorizacaoIaLgpd(autorizouIa: boolean): Promise<ConsentimentoLgpd> {
  const atual = await lerConsentimentoLgpd();
  const proximo: ConsentimentoLgpd = {
    aceito: atual?.aceito ?? true,
    versao: atual?.versao ?? VERSAO_TERMOS_LGPD,
    aceitoEm: atual?.aceitoEm ?? new Date().toISOString(),
    autorizouIa,
  };
  await gravarBruto(CHAVE_LGPD, JSON.stringify(proximo));
  return proximo;
}

export async function revogarConsentimentoLgpd(): Promise<void> {
  await gravarBruto(CHAVE_LGPD, null);
}

export function montarExportacaoDadosLgpd(params: {
  usuario: { id: string; nome: string; email: string; provedor: string } | null;
  consentimento: ConsentimentoLgpd | null;
  rotina: unknown;
}): string {
  return JSON.stringify(
    {
      exportadoEm: new Date().toISOString(),
      versaoTermos: VERSAO_TERMOS_LGPD,
      titular: params.usuario,
      consentimentoLgpd: params.consentimento,
      dadosRotina: params.rotina,
    },
    null,
    2
  );
}
