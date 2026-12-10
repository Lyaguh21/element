import { Badge, Box, Divider, Group, Image, NavLink, Stack, Text, ThemeIcon, UnstyledButton } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, NavLink as RouterNavLink, useLocation } from 'react-router';
import { homeFor, planQuery, sessionQuery, useSignOut } from '@/entities/session';
import { teacherWorks } from '@/entities/work';
import { navigation } from '@/shared/config/navigation';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { TimeZoneSettings } from './time-zone-settings';
import { TelegramSettings } from './telegram-settings';
import { GuideDialog } from './guide-dialog';
import styles from './cabinet-layout.module.css';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const { data: account } = useQuery(sessionQuery);
  const signOut = useSignOut();
  const [settings, setSettings] = useState(false);
  const [telegram, setTelegram] = useState(false);
  const [guide, setGuide] = useState(false);
  const role = account?.role ?? 'TUTOR';
  const home = homeFor(role);
  const { data: plan } = useQuery({ ...planQuery, enabled: account?.role === 'TUTOR' || account?.role === 'STUDENT' });
  const items = role === 'TUTOR' ? navigation : role === 'STUDENT' ? [
    { path: '/student', label: 'Мои работы', icon: 'checkbox' },
    { path: '/student/schedule', label: 'Расписание', icon: 'calendar' },
    { path: '/student/materials', label: 'Материалы', icon: 'book' },
    { path: '/student/chats', label: 'Чаты групп', icon: 'message' },
  ] as const : [{ path: home, label: 'Главная', icon: 'dashboard' }, { path: '/parent/schedule', label: 'Расписание', icon: 'calendar' },
    { path: '/parent/finances', label: 'Оплата занятий', icon: 'wallet' }] as const;
  const { data: works } = useQuery({ ...teacherWorks, enabled: role === 'TUTOR' });
  const waiting = works?.filter(({ submittedAt, reviewedAt }) => submittedAt && !reviewedAt).length ?? 0;

  return (
    <Stack className={styles.sidebarContent} justify="space-between">
      <Stack gap={24}>
        <Group renderRoot={(props) => <Link {...props} to={home} onClick={onNavigate} />} className={styles.brand} gap={10} pl={4} wrap="nowrap">
          <Image src="/assets/logo.svg" alt="" w={40} h={40} />
          <Text component="span" className={styles.wordmark}>Элемент</Text>
        </Group>
        <Stack component="nav" aria-label="Основная навигация" gap={8}>
          {items.map((item) => (
            <NavLink key={item.path} component={RouterNavLink} to={item.path} end
              onClick={onNavigate} active={pathname === item.path ||
                (item.path === '/student' ? pathname.startsWith('/student/work/') : !['/', '/parent'].includes(item.path) && pathname.startsWith(item.path + '/'))} label={item.label}
              leftSection={<AssetIcon name={item.icon} />}
              rightSection={item.path === '/assignments' && waiting > 0 && <Badge className={styles.counter}>{waiting}</Badge>}
              classNames={{ root: styles.navLink, label: styles.navLabel, section: styles.navSection }} />
          ))}
        </Stack>
      </Stack>
      <Stack gap={16}>
        {plan?.aiAgentAvailable && <UnstyledButton onClick={() => setGuide(true)} px={8}>
          <Group gap={8}><AssetIcon name="course-ai" /><Text size="sm" fw={500}>Помощник по кабинету</Text></Group>
        </UnstyledButton>}
        <Divider />
        <Box component="details" className={styles.account}>
          <Group component="summary" className={styles.accountSummary} gap={10} wrap="nowrap">
            <ThemeIcon size={36} bg="var(--element-surface)" radius="xl"><AssetIcon name="user" /></ThemeIcon>
            <Stack gap={2} flex={1}>
              <Text fw={500} size="sm" lh="20px" truncate>{account?.name}</Text>
              <Text c="dimmed" size="xs" lh="16px">{role === 'STUDENT' ? 'Ученик' : role === 'PARENT' ? 'Родитель' : 'Репетитор'}</Text>
            </Stack>
            <AssetIcon name="chevron-down" />
          </Group>
          <Text component={Link} to="/support" onClick={onNavigate} px={12} pb={12} size="xs" c="dimmed" display="block">Сообщить об ошибке</Text>
          <UnstyledButton px={12} pb={12} display="block" onClick={() => setSettings(true)}><Text size="xs">Часовой пояс</Text></UnstyledButton>
          {(role === 'TUTOR' || role === 'STUDENT') && <UnstyledButton px={12} pb={12} display="block" onClick={() => setTelegram(true)}>
            <Text size="xs">Уведомления в Telegram</Text>
          </UnstyledButton>}
          <UnstyledButton px={12} pb={12} display="block" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            <Text size="xs">{signOut.isPending ? 'Выходим…' : 'Выйти'}</Text>
          </UnstyledButton>
          {signOut.error && <Text role="alert" size="xs" px={12} pb={12} c="red.9">{signOut.error.message}</Text>}
        </Box>
      </Stack>
      {settings && <TimeZoneSettings onClose={() => setSettings(false)} />}
      {telegram && <TelegramSettings onClose={() => setTelegram(false)} />}
      {guide && <GuideDialog close={() => { setGuide(false); onNavigate?.(); }} />}
    </Stack>
  );
}
