/** Tipos de domínio espelhando supabase/migrations/0001_esquema_inicial.sql */

export type ModoDia = 'padrao' | 'reduzido' | 'sobrevivencia';
export type NivelEnergia = 'alta' | 'media' | 'baixa';
export type TipoBloco = 'treino' | 'estudo' | 'entrega' | 'descanso';
export type VersaoBloco = 'completa' | 'express' | 'micro';
export type StatusBloco = 'pendente' | 'concluido' | 'movido' | 'pulado';
export type BarraXp = 'foco' | 'corpo' | 'consistencia';

export type JanelaTrabalho = {
  id: string;
  dia_semana: number;
  inicio: string; // "HH:MM"
  fim: string;
  deslocamento_min: number;
  dia_pesado: boolean;
};

export type Treino = {
  id: string;
  nome: string;
  descricao?: string | null;
  duracao_completa: number;
  duracao_express: number;
  dias_semana: number[];
  playlist_spotify?: string | null;
};

export type Materia = {
  id: string;
  nome: string;
  prioridade: 1 | 2 | 3;
  ultimo_estudo?: string | null;
};

export type Entrega = {
  id: string;
  materia_id?: string | null;
  titulo: string;
  prazo?: string | null;
  concluida: boolean;
  uid?: string;
};

export type Bloco = {
  id: string;
  tipo: TipoBloco;
  versao: VersaoBloco;
  titulo: string;
  inicio?: string | null;
  duracao_min: number;
  status: StatusBloco;
  nota?: string | null;
  treino_id?: string;
  materia_id?: string;
  entrega_id?: string;
};

export type Dia = {
  id: string;
  data: string;
  modo: ModoDia;
  energia?: NivelEnergia | null;
  descanso_planejado: boolean;
  expediente_fim_real?: string | null;
  blocos: Bloco[];
};

export const ROTULO_MODO: Record<ModoDia, string> = {
  padrao: 'Padrão',
  reduzido: 'Reduzido',
  sobrevivencia: 'Sobrevivência',
};

export const ROTULO_ENERGIA: Record<NivelEnergia, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
};

export const ICONE_ENERGIA: Record<NivelEnergia, 'flash-outline' | 'partly-sunny-outline' | 'battery-half-outline'> = {
  alta: 'flash-outline',
  media: 'partly-sunny-outline',
  baixa: 'battery-half-outline',
};
