import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

export type UsuarioLocal = {
  id: string;
  nome: string;
  email: string;
  provedor: 'email' | 'google' | 'demo';
  senhaHash?: string;
  criadoEm: string;
};

const CHAVE_USUARIOS = 'lifeos_db_usuarios_v1';
const CHAVE_SESSAO_ATUAL = 'lifeos_db_sessao_v1';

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
    senhaHash: await hashSenha(senha),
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
