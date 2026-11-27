import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { colors, fontSize, spacing, type } from '@/constants/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type Props = {
  icon?: IoniconName;
  title: string;
  message?: string;
  action?: React.ReactNode;
  compact?: boolean;
};

export function EmptyState({
  icon = 'information-circle-outline',
  title,
  message,
  action,
  compact = false,
}: Props) {
  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={styles.iconWrapper}>
        <Ionicons name={icon} size={compact ? 36 : 48} color={colors.textMuted} />
      </View>
      <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
      {message && <Text style={[styles.message, compact && styles.messageCompact]}>{message}</Text>}
      {action && <View style={styles.actionWrapper}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.md,
  },
  containerCompact: {
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  iconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...type.sectionLabel,
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
  },
  titleCompact: {
    fontSize: 17,
    lineHeight: 20,
  },
  message: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
  },
  messageCompact: {
    fontSize: fontSize.sm,
    lineHeight: 18,
  },
  actionWrapper: {
    marginTop: spacing.sm,
  },
});
