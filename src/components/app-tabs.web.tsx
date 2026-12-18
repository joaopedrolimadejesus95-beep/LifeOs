import { Ionicons } from '@expo/vector-icons';
import { Tabs, TabList, TabTrigger, TabSlot, TabTriggerSlotProps, TabListProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

type IconeTab = ComponentProps<typeof Ionicons>['name'];

/** Dock inferior moderno para Web espelhando as 5 abas mobile */
export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icone="sunny-outline" iconeAtivo="sunny">
              Hoje
            </TabButton>
          </TabTrigger>
          <TabTrigger name="chat" href="/chat" asChild>
            <TabButton icone="chatbubble-outline" iconeAtivo="chatbubble">
              Conversar
            </TabButton>
          </TabTrigger>
          <TabTrigger name="semana" href="/semana" asChild>
            <TabButton icone="calendar-outline" iconeAtivo="calendar">
              Semana
            </TabButton>
          </TabTrigger>
          <TabTrigger name="progresso" href="/progresso" asChild>
            <TabButton icone="stats-chart-outline" iconeAtivo="stats-chart">
              Progresso
            </TabButton>
          </TabTrigger>
          <TabTrigger name="configuracoes" href="/configuracoes" asChild>
            <TabButton icone="settings-outline" iconeAtivo="settings">
              Ajustes
            </TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    icone: IconeTab;
    iconeAtivo: IconeTab;
  };

export function TabButton({ children, isFocused, icone, iconeAtivo, ...props }: TabButtonProps) {
  const tema = useTheme();
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        styles.tabBtn,
        isFocused && { backgroundColor: tema.accentSoft },
        pressed && { opacity: 0.75 },
      ]}>
      <Ionicons
        name={isFocused ? iconeAtivo : icone}
        size={20}
        color={isFocused ? tema.accentText : tema.textSecondary}
      />
      <ThemedText
        numberOfLines={1}
        style={[
          styles.tabLabel,
          { color: isFocused ? tema.text : tema.textSecondary, fontWeight: isFocused ? '600' : '500' },
        ]}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const tema = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      style={[
        styles.tabListContainer,
        {
          backgroundColor: tema.backgroundElement,
          borderTopColor: tema.border,
          paddingBottom: Math.max(8, insets.bottom + 4),
        },
      ]}>
      <View style={styles.innerContainer}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
  },
  innerContainer: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: MaxContentWidth,
    justifyContent: 'space-around',
    gap: Spacing.one,
  },
  tabBtn: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: Radius.md,
    gap: 2,
  },
  tabLabel: { fontSize: 11 },
});
