import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

export type UsuarioLocal = {
  id: string;
  nome: string;
  email: string;
  provedor: 'email' | 'google' | 'demo';
  emailVerificado?: boolean;
  salt?: string;
  senhaHash?: string;
  criadoEm: string;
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
const MAX_TENTATIVAS_CODIGO = 5;
const MAX_TENTATIVAS_SENHA = 5;
const BLOQUEIO_MS = 60 * 1000;

const tentativasLogin = new Map<string, ControleTentativas>();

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
    return {
      id: 'convidado',
      nome: 'Visitante',
      email: 'modo-offline@lifeos.app',
      provedor: 'demo',
      criadoEm: new Date().toISOString(),
    };
  }
  const usuarios = await listarUsuariosLocais();
  return usuarios.find((u) => u.id === id) ?? null;
}

export async function definirSessaoLocal(usuarioId: string | null) {
  await gravarBruto(CHAVE_SESSAO_ATUAL, usuarioId);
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
  const controle = tentativasLogin.get(email);
  if (controle && controle.bloqueadoAte > agora) {
    throw new Error('Muitas tentativas seguidas. Aguarde 1 minuto e tente novamente.');
  }

  const usuarios = await listarUsuariosLocais();
  const usuario = usuarios.find((u) => u.email === email);
  if (!usuario) throw new Error('Conta não encontrada. Crie uma conta ou entre com Google.');
  if (usuario.provedor === 'google') {
    throw new Error('Esta conta foi criada com Google. Use o botão "Continuar com Google".');
  }

  const hash = await hashSenha(params.senha, usuario.salt ?? 'lifeos_salt_v1');
  if (usuario.senhaHash !== hash) {
    const prox = (controle?.tentativas ?? 0) + 1;
    tentativasLogin.set(email, {
      tentativas: prox,
      bloqueadoAte: prox >= MAX_TENTATIVAS_SENHA ? agora + BLOQUEIO_MS : 0,
    });
    if (prox >= MAX_TENTATIVAS_SENHA) {
      throw new Error('Muitas tentativas incorretas. Conta bloqueada por 1 minuto.');
    }
    throw new Error('Senha incorreta.');
  }

  tentativasLogin.delete(email);
  await definirSessaoLocal(usuario.id);
  return usuario;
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
    // Impede tomada de conta: e-mail cadastrado com senha não pode ser aberto pelo Google Demo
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

/** Gera código de 6 dígitos com CSPRNG e salva apenas seu hash SHA-256 */
export async function gerarCodigoEmail(emailBruto: string): Promise<string> {
  const email = emailBruto.trim().toLowerCase();
  if (!email.includes('@') || !email.includes('.')) {
    throw new Error('Informe um e-mail válido.');
  }

  const bytes = Crypto.getRandomBytes(4);
  const num =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const codigo = String(100000 + (num % 900000));

  const bruto = await lerBruto(CHAVE_CODIGOS);
  const lista: CodigoPendente[] = bruto ? (JSON.parse(bruto) as CodigoPendente[]) : [];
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

export async function validarCodigoEmail(emailBruto: string, codigoDigitado: string): Promise<void> {
  const email = emailBruto.trim().toLowerCase();
  const bruto = await lerBruto(CHAVE_CODIGOS);
  const lista: CodigoPendente[] = bruto ? (JSON.parse(bruto) as CodigoPendente[]) : [];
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

  await gravarBruto(
    CHAVE_CODIGOS,
    JSON.stringify(lista.filter((c) => c.email !== email))
  );
}

export async function entrarOuCriarPorCodigoEmail(params: {
  email: string;
  codigo: string;
  nome?: string;
}): Promise<UsuarioLocal> {
  await validarCodigoEmail(params.email, params.codigo);
  const email = params.email.trim().toLowerCase();
  const usuarios = await listarUsuariosLocais();
  const existente = usuarios.find((u) => u.email === email);

  if (existente) {
    const atualizado = existente.emailVerificado
      ? existente
      : { ...existente, emailVerificado: true };
    if (!existente.emailVerificado) {
      await salvarUsuariosLocais(usuarios.map((u) => (u.id === existente.id ? atualizado : u)));
    }
    await definirSessaoLocal(atualizado.id);
    return atualizado;
  }

  const novo: UsuarioLocal = {
    id: `usr_${Date.now().toString(36)}_${bytesParaHex(Crypto.getRandomBytes(3))}`,
    nome: params.nome?.trim() || email.split('@')[0],
    email,
    provedor: 'email',
    emailVerificado: true,
    criadoEm: new Date().toISOString(),
  };
  await salvarUsuariosLocais([...usuarios, novo]);
  await definirSessaoLocal(novo.id);
  return novo;
}
