import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function pedirPermissaoNotificacoes(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const atual = await Notifications.getPermissionsAsync();
  if (atual.granted) return true;
  const pedido = await Notifications.requestPermissionsAsync();
  return pedido.granted;
}

/**
 * Agenda lembrete diário para o Ritual de Fim de Expediente.
 * Cancela agendamentos anteriores para evitar duplicatas.
 */
export async function agendarRitualFimExpediente(hhmm: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const permitido = await pedirPermissaoNotificacoes();
  if (!permitido) return false;

  await Notifications.cancelAllScheduledNotificationsAsync();
  const [hour, minute] = hhmm.split(':').map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return false;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Fim de expediente 🌇',
      body: 'Como está sua energia? Toque para ajustar treino e estudo de hoje.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
  return true;
}
