import { Badge, Box, Divider, Group, Image, NavLink, Stack, Text, ThemeIcon } from '@mantine/core';
import { Link, NavLink as RouterNavLink, useLocation } from 'react-router';
import { navigation } from '@/shared/config/navigation';
import { AssetIcon } from '@/shared/ui/asset-icon';
import styles from './cabinet-layout.module.css';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();

  return (
    <Stack className={styles.sidebarContent} justify="space-between">
      <Stack gap={24}>
        <Group renderRoot={(props) => <Link {...props} to="/" onClick={onNavigate} />} className={styles.brand} gap={10} pl={4} wrap="nowrap">
          <Image src="/assets/logo.svg" alt="" w={40} h={40} />
          <Text component="span" className={styles.wordmark}>Элемент</Text>
        </Group>
        <Stack component="nav" aria-label="Основная навигация" gap={8}>
          {navigation.map((item) => (
            <NavLink key={item.path} component={RouterNavLink} to={item.path} end
              onClick={onNavigate} active={pathname === item.path} label={item.label}
              leftSection={<AssetIcon name={item.icon} />}
              rightSection={'count' in item && <Badge className={styles.counter}>{item.count}</Badge>}
              classNames={{ root: styles.navLink, label: styles.navLabel, section: styles.navSection }} />
          ))}
        </Stack>
      </Stack>
      <Stack gap={16}>
        <Divider />
        <Box component="details" className={styles.account}>
          <Group component="summary" className={styles.accountSummary} gap={10} wrap="nowrap">
            <ThemeIcon size={36} bg="var(--element-surface)" radius="xl"><AssetIcon name="user" /></ThemeIcon>
            <Stack gap={2} flex={1}>
              <Text fw={500} size="sm" lh="20px">Артем</Text>
              <Text c="dimmed" size="xs" lh="16px">Репетитор</Text>
            </Stack>
            <AssetIcon name="chevron-down" />
          </Group>
          <Text px={12} pb={12} size="xs" c="dimmed">Демонстрационный аккаунт</Text>
        </Box>
      </Stack>
    </Stack>
  );
}
