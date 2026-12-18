import { Platform } from 'react-native';

const MAX_DATA_URI_CHARS = 350_000;

/** Valida se a URI ou data URI da foto de perfil é segura para renderização e persistência */
export function validarFotoPerfil(raw?: string | null): string | undefined {
  const limpa = raw?.trim();
  if (!limpa) return undefined;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[a-z0-9+/=]+$/i.test(limpa)) {
    return limpa.length <= MAX_DATA_URI_CHARS ? limpa : undefined;
  }
  if (/^(https:\/\/|file:\/\/|content:\/\/|ph:\/\/)/i.test(limpa)) {
    return limpa.length <= 2048 ? limpa : undefined;
  }
  return undefined;
}

async function redimensionarFotoWeb(arquivo: File, maxPx = 256): Promise<string> {
  if (!arquivo.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem (JPG, PNG ou WebP).');
  }
  const objectUrl = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
      el.src = objectUrl;
    });

    const lado = Math.max(1, Math.min(img.width, img.height));
    const sx = Math.floor((img.width - lado) / 2);
    const sy = Math.floor((img.height - lado) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = maxPx;
    canvas.height = maxPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível neste navegador.');
    ctx.drawImage(img, sx, sy, lado, lado, 0, 0, maxPx, maxPx);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (!validarFotoPerfil(dataUrl)) {
      throw new Error('A imagem ficou muito grande após compressão. Tente outra foto.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function escolherFotoWeb(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/*';

    let finalizado = false;
    const concluir = (fn: () => void) => {
      if (finalizado) return;
      finalizado = true;
      window.removeEventListener('focus', aoVoltarFoco);
      input.removeEventListener('cancel', aoCancelar);
      fn();
    };

    const aoCancelar = () => {
      concluir(() => resolve(null));
    };

    const aoVoltarFoco = () => {
      setTimeout(() => {
        if (!finalizado && (!input.files || input.files.length === 0)) {
          concluir(() => resolve(null));
        }
      }, 450);
    };

    input.addEventListener('cancel', aoCancelar);
    window.addEventListener('focus', aoVoltarFoco);
    input.onchange = async () => {
      const arquivo = input.files?.[0];
      if (!arquivo) {
        concluir(() => resolve(null));
        return;
      }
      try {
        const comprimida = await redimensionarFotoWeb(arquivo, 256);
        concluir(() => resolve(comprimida));
      } catch (err) {
        concluir(() => reject(err));
      }
    };
    input.click();
  });
}

/** Abre a galeria (mobile) ou seletor de arquivos (Web) e retorna foto quadrada compacta ou null se cancelado. */
export async function escolherFotoPerfil(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return escolherFotoWeb();
  }

  const ImagePicker = await import('expo-image-picker');
  const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permissao.granted) {
    throw new Error('Permita acesso às fotos nas configurações do aparelho para escolher uma imagem.');
  }

  const resultado = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.45,
    base64: true,
  });

  if (resultado.canceled || !resultado.assets?.length) {
    return null;
  }

  const ativo = resultado.assets[0];
  if (ativo.base64) {
    const mimeBruto = (ativo.mimeType ?? 'image/jpeg').toLowerCase();
    const mime =
      mimeBruto === 'image/png' || mimeBruto === 'image/webp' || mimeBruto === 'image/jpeg'
        ? mimeBruto
        : 'image/jpeg';
    const dataUri = `data:${mime};base64,${ativo.base64}`;
    const validada = validarFotoPerfil(dataUri);
    if (validada) return validada;
    throw new Error('A foto escolhida ficou muito grande. Tente recortar mais ou escolher outra imagem.');
  }
  const uriValidada = validarFotoPerfil(ativo.uri);
  if (!uriValidada) {
    throw new Error('Formato ou tamanho de foto não suportado.');
  }
  return uriValidada;
}
