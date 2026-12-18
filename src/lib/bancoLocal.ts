import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

export type UsuarioLocal = {
  id: string;
  nome: string;
  email: string;
  provedor: 'email' | 'google' | 'demo';
  emailVerificado?: boolean;
  objetivo?: string;
  bio?: string;
  avatarEmoji?: string;
  avatarCor?: string;
  avatarFoto?: string;
  salt?: string;
  senhaHash?: string;
  criadoEm: string;
};

export type PatchPerfil = {
  nome?: string;
  objetivo?: string;
  bio?: string;
  avatarEmoji?: string;
  avatarCor?: string;
  avatarFoto?: string;
};

type CodigoPendente = {
  email: string;
  codigoHash: string;
  tentativas: number;
  expiraEm: number;
};

type ControleTentativas = {
  tentativas: number;
  bloqueadoAte: number;
};

const CHAVE_USUARIOS = 'lifeos_db_usuarios_v1';
const CHAVE_SESSAO_ATUAL = 'lifeos_db_sessao_v1';
const CHAVE_CODIGOS = 'lifeos_db_codigos_v2';
const CHAVE_BLOQUEIOS = 'lifeos_db_bloqueios_v1';
const CHAVE_PERFIL_CONVIDADO = 'lifeos_db_perfil_convidado_v1';
const MAX_TENTATIVAS_CODIGO = 5;
const MAX_TENTATIVAS_SENHA = 5;
const BLOQUEIO_MS = 60 * 1000;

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

function bytesParaHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function gerarSalt(): string {
  return bytesParaHex(Crypto.getRandomBytes(16));
}

/** Hash com salt único por usuário e múltiplas iterações de SHA-256 */
export async function hashSenha(senha: string, salt = 'lifeos_salt_v1'): Promise<string> {
  let atual = `${salt}:${senha}`;
  const iteracoes = salt === 'lifeos_salt_v1' ? 1 : 200;
  for (let i = 0; i < iteracoes; i++) {
    atual = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, atual);
  }
  return atual;
}

async function hashCodigo(email: string, codigo: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `lifeos_code:${email}:${codigo}`
  );
}

async function lerBloqueios(): Promise<Record<string, ControleTentativas>> {
  const bruto = await lerBruto(CHAVE_BLOQUEIOS);
  if (!bruto) return {};
  try {
    return JSON.parse(bruto) as Record<string, ControleTentativas>;
  } catch {
    return {};
  }
}

async function salvarBloqueios(mapa: Record<string, ControleTentativas>) {
  await gravarBruto(CHAVE_BLOQUEIOS, JSON.stringify(mapa));
}

export async function listarUsuariosLocais(): Promise<UsuarioLocal[]> {
  const bruto = await lerBruto(CHAVE_USUARIOS);
  if (!bruto) return [];
  try {
    return JSON.parse(bruto) as UsuarioLocal[];
  } catch {
    return [];
  }
}

async function salvarUsuariosLocais(lista: UsuarioLocal[]) {
  await gravarBruto(CHAVE_USUARIOS, JSON.stringify(lista));
}

export async function obterSessaoLocal(): Promise<UsuarioLocal | null> {
  const id = await lerBruto(CHAVE_SESSAO_ATUAL);
  if (!id) return null;
  if (id === 'convidado') {
    const bruto = await lerBruto(CHAVE_PERFIL_CONVIDADO);
    let extra: PatchPerfil = {};
    if (bruto) {
      try {
        extra = JSON.parse(bruto) as PatchPerfil;
      } catch {
        extra = {};
      }
    }
    return {
      id: 'convidado',
      nome: extra.nome || 'Visitante',
      email: 'modo-offline@lifeos.app',
      provedor: 'demo',
      objetivo: extra.objetivo,
      bio: extra.bio,
      avatarEmoji: extra.avatarEmoji,
      avatarCor: extra.avatarCor,
      avatarFoto: extra.avatarFoto,
      criadoEm: new Date().toISOString(),
    };
  }
  const usuarios = await listarUsuariosLocais();
  return usuarios.find((u) => u.id === id) ?? null;
}

export async function definirSessaoLocal(usuarioId: string | null) {
  await gravarBruto(CHAVE_SESSAO_ATUAL, usuarioId);
}

export async function atualizarPerfilUsuarioLocal(
  usuarioId: string,
  patch: PatchPerfil
): Promise<UsuarioLocal | null> {
  const limpo: PatchPerfil = {
    ...(patch.nome !== undefined ? { nome: patch.nome.trim() } : {}),
    ...(patch.objetivo !== undefined ? { objetivo: patch.objetivo.trim() } : {}),
    ...(patch.bio !== undefined ? { bio: patch.bio.trim() } : {}),
    ...(patch.avatarEmoji !== undefined ? { avatarEmoji: patch.avatarEmoji } : {}),
    ...(patch.avatarCor !== undefined ? { avatarCor: patch.avatarCor } : {}),
    ...(patch.avatarFoto !== undefined ? { avatarFoto: patch.avatarFoto.trim() } : {}),
  };

  if (limpo.nome !== undefined && limpo.nome.length < 2) {
    throw new Error('Informe um nome com pelo menos 2 letras.');
  }

  if (usuarioId === 'convidado') {
    const atual = await obterSessaoLocal();
    const proximo: UsuarioLocal = {
      id: 'convidado',
      nome: limpo.nome ?? atual?.nome ?? 'Visitante',
      email: 'modo-offline@lifeos.app',
      provedor: 'demo',
      objetivo: limpo.objetivo ?? atual?.objetivo,
      bio: limpo.bio ?? atual?.bio,
      avatarEmoji: limpo.avatarEmoji ?? atual?.avatarEmoji,
      avatarCor: limpo.avatarCor ?? atual?.avatarCor,
      avatarFoto:
        patch.avatarFoto !== undefined ? (limpo.avatarFoto || undefined) : atual?.avatarFoto,
      criadoEm: atual?.criadoEm ?? new Date().toISOString(),
    };
    await gravarBruto(CHAVE_PERFIL_CONVIDADO, JSON.stringify(proximo));
    return proximo;
  }

  const usuarios = await listarUsuariosLocais();
  let atualizado: UsuarioLocal | null = null;
  const proximos = usuarios.map((u) => {
    if (u.id !== usuarioId) return u;
    atualizado = {
      ...u,
      ...limpo,
      avatarFoto:
        patch.avatarFoto !== undefined ? (limpo.avatarFoto || undefined) : u.avatarFoto,
    };
    return atualizado;
  });
  if (atualizado) await salvarUsuariosLocais(proximos);
  return atualizado;
}

export async function cadastrarUsuarioLocal(params: {
  nome: string;
  email: string;
  senha: string;
}): Promise<UsuarioLocal> {
  const nome = params.nome.trim();
  const email = params.email.trim().toLowerCase();
  const senha = params.senha;

  if (nome.length < 2) throw new Error('Informe seu nome (mínimo 2 letras).');
  if (!email.includes('@') || !email.includes('.')) throw new Error('Informe um e-mail válido.');
  if (senha.length < 4) throw new Error('A senha precisa ter pelo menos 4 caracteres.');

  const usuarios = await listarUsuariosLocais();
  if (usuarios.some((u) => u.email === email)) {
    throw new Error('Já existe uma conta com este e-mail.');
  }

  const salt = gerarSalt();
  const novo: UsuarioLocal = {
    id: `usr_${Date.now().toString(36)}_${bytesParaHex(Crypto.getRandomBytes(3))}`,
    nome,
    email,
    provedor: 'email',
    emailVerificado: true,
    salt,
    senhaHash: await hashSenha(senha, salt),
    criadoEm: new Date().toISOString(),
  };

  await salvarUsuariosLocais([...usuarios, novo]);
  await definirSessaoLocal(novo.id);
  return novo;
}

export async function entrarUsuarioLocal(params: {
  email: string;
  senha: string;
}): Promise<UsuarioLocal> {
  const email = params.email.trim().toLowerCase();
  const agora = Date.now();
  const bloqueios = await lerBloqueios();
  const controle = bloqueios[email];
  if (controle && controle.bloqueadoAte > agora) {
    throw new Error('Muitas tentativas seguidas. Aguarde 1 minuto e tente novamente.');
  }

  const usuarios = await listarUsuariosLocais();
  const usuario = usuarios.find((u) => u.email === email);

  const registrarFalha = async () => {
    const bloqueioExpirado = Boolean(
      controle && controle.bloqueadoAte > 0 && controle.bloqueadoAte <= agora
    );
    const baseTentativas = controle && !bloqueioExpirado ? controle.tentativas : 0;
    const prox = baseTentativas + 1;
    bloqueios[email] = {
      tentativas: prox,
      bloqueadoAte: prox >= MAX_TENTATIVAS_SENHA ? agora + BLOQUEIO_MS : 0,
    };
    await salvarBloqueios(bloqueios);
    if (prox >= MAX_TENTATIVAS_SENHA) {
      throw new Error('Muitas tentativas incorretas. Aguarde 1 minuto e tente novamente.');
    }
    throw new Error('E-mail ou senha inválidos.');
  };

  // Sempre executa o hash para evitar enumeração por tempo ou mensagem diferente
  const hash = await hashSenha(params.senha, usuario?.salt ?? 'lifeos_salt_v1');
  if (!usuario || usuario.provedor === 'google' || usuario.senhaHash !== hash) {
    await registrarFalha();
  }

  if (controle) {
    delete bloqueios[email];
    await salvarBloqueios(bloqueios);
  }
  await definirSessaoLocal(usuario!.id);
  return usuario!;
}

export async function entrarComGoogleDemo(params: {
  nome: string;
  email: string;
}): Promise<UsuarioLocal> {
  const nome = params.nome.trim() || 'Usuário Google';
  const email = params.email.trim().toLowerCase();
  if (!email.includes('@')) throw new Error('Informe um e-mail Google válido.');

  const usuarios = await listarUsuariosLocais();
  const existente = usuarios.find((u) => u.email === email);
  if (existente) {
    if (existente.provedor !== 'google') {
      throw new Error('Este e-mail já está cadastrado com senha. Entre com e-mail e senha.');
    }
    await definirSessaoLocal(existente.id);
    return existente;
  }

  const novo: UsuarioLocal = {
    id: `goog_${Date.now().toString(36)}_${bytesParaHex(Crypto.getRandomBytes(3))}`,
    nome,
    email,
    provedor: 'google',
    emailVerificado: true,
    criadoEm: new Date().toISOString(),
  };

  await salvarUsuariosLocais([...usuarios, novo]);
  await definirSessaoLocal(novo.id);
  return novo;
}

async function lerCodigosPendentes(): Promise<CodigoPendente[]> {
  const bruto = await lerBruto(CHAVE_CODIGOS);
  if (!bruto) return [];
  try {
    const parsed = JSON.parse(bruto);
    return Array.isArray(parsed) ? (parsed as CodigoPendente[]) : [];
  } catch {
    return [];
  }
}

/** Gera código de 6 dígitos com CSPRNG para validação de cadastro por e-mail */
export async function gerarCodigoEmail(emailBruto: string): Promise<string> {
  const email = emailBruto.trim().toLowerCase();
  if (!email.includes('@') || !email.includes('.')) {
    throw new Error('Informe um e-mail válido.');
  }

  const usuarios = await listarUsuariosLocais();
  if (usuarios.some((u) => u.email === email)) {
    throw new Error('Já existe uma conta com este e-mail.');
  }

  const bytes = Crypto.getRandomBytes(4);
  const num = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const codigo = String(100000 + (num % 900000));

  const lista = await lerCodigosPendentes();
  const filtrada = lista.filter((c) => c.email !== email && c.expiraEm > Date.now());
  filtrada.push({
    email,
    codigoHash: await hashCodigo(email, codigo),
    tentativas: 0,
    expiraEm: Date.now() + 10 * 60 * 1000,
  });
  await gravarBruto(CHAVE_CODIGOS, JSON.stringify(filtrada));
  return codigo;
}

export async function validarCodigoEmail(
  emailBruto: string,
  codigoDigitado: string,
  opcoes?: { manterAposValidacao?: boolean }
): Promise<void> {
  const email = emailBruto.trim().toLowerCase();
  const lista = await lerCodigosPendentes();
  const registro = lista.find((c) => c.email === email);

  if (!registro) throw new Error('Nenhum código ativo para este e-mail. Solicite um novo.');
  if (Date.now() > registro.expiraEm) {
    await gravarBruto(
      CHAVE_CODIGOS,
      JSON.stringify(lista.filter((c) => c.email !== email))
    );
    throw new Error('Código expirado. Solicite um novo.');
  }

  const hashDigitado = await hashCodigo(email, codigoDigitado.trim());
  if (registro.codigoHash !== hashDigitado) {
    const novasTentativas = registro.tentativas + 1;
    if (novasTentativas >= MAX_TENTATIVAS_CODIGO) {
      await gravarBruto(
        CHAVE_CODIGOS,
        JSON.stringify(lista.filter((c) => c.email !== email))
      );
      throw new Error('Muitas tentativas incorretas. Solicite um novo código.');
    }
    await gravarBruto(
      CHAVE_CODIGOS,
      JSON.stringify(
        lista.map((c) => (c.email === email ? { ...c, tentativas: novasTentativas } : c))
      )
    );
    throw new Error('Código incorreto.');
  }

  if (!opcoes?.manterAposValidacao) {
    await gravarBruto(
      CHAVE_CODIGOS,
      JSON.stringify(lista.filter((c) => c.email !== email))
    );
  }
}

export async function consumirCodigoEmail(emailBruto: string): Promise<void> {
  const email = emailBruto.trim().toLowerCase();
  const lista = await lerCodigosPendentes();
  await gravarBruto(
    CHAVE_CODIGOS,
    JSON.stringify(lista.filter((c) => c.email !== email))
  );
}
