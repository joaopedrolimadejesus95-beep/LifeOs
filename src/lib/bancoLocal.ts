import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

export type UsuarioLocal = {
  id: string;
  nome: string;
  email: string;
  provedor: 'email' | 'google' | 'demo';
  emailVerificado?: boolean;
  senhaHash?: string;
  criadoEm: string;
};

type CodigoPendente = {
  email: string;
  codigo: string;
  expiraEm: number;
};

const CHAVE_USUARIOS = 'lifeos_db_usuarios_v1';
const CHAVE_SESSAO_ATUAL = 'lifeos_db_sessao_v1';
const CHAVE_CODIGOS = 'lifeos_db_codigos_v1';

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

export async function hashSenha(senha: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `lifeos_salt_v1:${senha}`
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

  const novo: UsuarioLocal = {
    id: `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    nome,
    email,
    provedor: 'email',
    emailVerificado: true,
    senhaHash: await hashSenha(senha),
    criadoEm: new Date().toISOString(),
  };

  await salvarUsuariosLocais([...usuarios, novo]);
  await definirSessaoLocal(novo.id);
  return novo;
}

export async function gerarCodigoEmail(emailBruto: string): Promise<string> {
  const email = emailBruto.trim().toLowerCase();
  if (!email.includes('@') || !email.includes('.')) {
    throw new Error('Informe um e-mail válido.');
  }
  const codigo = String(Math.floor(100000 + Math.random() * 900000));
  const bruto = await lerBruto(CHAVE_CODIGOS);
  const lista: CodigoPendente[] = bruto ? (JSON.parse(bruto) as CodigoPendente[]) : [];
  const filtrada = lista.filter((c) => c.email !== email && c.expiraEm > Date.now());
  filtrada.push({ email, codigo, expiraEm: Date.now() + 10 * 60 * 1000 });
  await gravarBruto(CHAVE_CODIGOS, JSON.stringify(filtrada));
  return codigo;
}

export async function validarCodigoEmail(emailBruto: string, codigoDigitado: string): Promise<void> {
  const email = emailBruto.trim().toLowerCase();
  const bruto = await lerBruto(CHAVE_CODIGOS);
  const lista: CodigoPendente[] = bruto ? (JSON.parse(bruto) as CodigoPendente[]) : [];
  const registro = lista.find((c) => c.email === email);

  if (!registro) throw new Error('Nenhum código ativo para este e-mail. Solicite um novo.');
  if (Date.now() > registro.expiraEm) throw new Error('Código expirado. Solicite um novo.');
  if (registro.codigo !== codigoDigitado.trim()) throw new Error('Código incorreto.');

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
    id: `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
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

export async function entrarUsuarioLocal(params: {
  email: string;
  senha: string;
}): Promise<UsuarioLocal> {
  const email = params.email.trim().toLowerCase();
  const usuarios = await listarUsuariosLocais();
  const usuario = usuarios.find((u) => u.email === email);
  if (!usuario) throw new Error('Conta não encontrada. Crie uma conta ou entre com Google.');
  if (usuario.provedor === 'google') {
    throw new Error('Esta conta foi criada com Google. Use o botão "Continuar com Google".');
  }

  const hash = await hashSenha(params.senha);
  if (usuario.senhaHash !== hash) throw new Error('Senha incorreta.');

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
    await definirSessaoLocal(existente.id);
    return existente;
  }

  const novo: UsuarioLocal = {
    id: `goog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    nome,
    email,
    provedor: 'google',
    criadoEm: new Date().toISOString(),
  };

  await salvarUsuariosLocais([...usuarios, novo]);
  await definirSessaoLocal(novo.id);
  return novo;
}
