import { EstadoVazio } from '@/components/cartao';
import { Tela } from '@/components/tela';

export default function ChatScreen() {
  return (
    <Tela titulo="Conversar" subtitulo="Monte e ajuste sua rotina falando naturalmente">
      <EstadoVazio
        emoji="💬"
        titulo="Chat chega na Fase 2"
        texto={'Você vai poder escrever coisas como "trabalho das 8h às 17h e quero treinar 4x por semana" e o app monta tudo, sempre pedindo confirmação.'}
      />
    </Tela>
  );
}
