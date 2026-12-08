import { Box, Button, Group, Popover, Stack, Text, UnstyledButton } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { cabinetQuery } from '@/shared/api/cabinet';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { useReadNotifications } from '../model/read-notifications';
import styles from './notifications.module.css';

export function Notifications() {
  const [opened, setOpened] = useState(false);
  const { data } = useQuery(cabinetQuery);
  const readIds = useReadNotifications((state) => state.readIds);
  const markRead = useReadNotifications((state) => state.markRead);
  const notifications = data?.notifications ?? [];
  const unreadIds = notifications.filter(({ id }) => !readIds.includes(id)).map(({ id }) => id);

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" offset={10}
      width={320} shadow="md" trapFocus>
      <Popover.Target>
        <UnstyledButton
          className={styles.trigger}
          data-empty={unreadIds.length === 0 || undefined}
          aria-label={unreadIds.length ? `Уведомления: непрочитанных ${unreadIds.length}` : 'Уведомления'}
          onClick={() => setOpened(!opened)}>
          <AssetIcon name="notifications" />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown className={styles.dropdown}>
        <Stack gap={8}>
          <Group justify="space-between" gap={4}>
            <Text fw={500}>Уведомления</Text>
            <Button size="compact-xs" h="auto" px={4} variant="subtle" disabled={!unreadIds.length}
              onClick={() => markRead(unreadIds)}>Прочитать все</Button>
          </Group>
          {notifications.map(({ id, title, description, to }) => (
            <UnstyledButton key={id} component={Link} to={to} className={styles.item}
              onClick={() => { markRead([id]); setOpened(false); }}>
              <Group gap={8} wrap="nowrap">
                {!readIds.includes(id) && <Box className={styles.dot} aria-label="Непрочитанное" />}
                <Text fw={500} size="sm">{title}</Text>
              </Group>
              <Text c="dimmed" size="xs">{description}</Text>
            </UnstyledButton>
          ))}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
