import { EstadoVazio } from '@/components/cartao';
import { Tela } from '@/components/tela';

export default function SemanaScreen() {
  return (
    <Tela titulo="Minha semana" subtitulo="Sua rotina base: trabalho, treinos e matérias">
      <EstadoVazio
        emoji="💼"
        titulo="Horário de trabalho"
        texto="Defina suas janelas de trabalho, deslocamento e quais dias costumam ser mais pesados."
      />
      <EstadoVazio
        emoji="💪"
        titulo="Treinos"
        texto="Cada treino terá uma versão completa e uma versão express para dias cansativos."
      />
      <EstadoVazio
        emoji="📚"
        titulo="Matérias e entregas"
        texto="Cadastre manualmente ou, na Fase 4, importe do Moodle e do Classroom."
      />
    </Tela>
  );
}
