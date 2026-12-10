import { Group, Kbd, Text, UnstyledButton } from '@mantine/core';
import { Spotlight, spotlight } from '@mantine/spotlight';
import type { SpotlightActionData } from '@mantine/spotlight';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useDirectoryQuery } from '@/entities/student-directory';
import { coursesQuery } from '@/entities/course';
import { navigation } from '@/shared/config/navigation';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { matchesSearch } from '../model/matches-search';
import styles from './cabinet-search.module.css';

const placeholder = 'Найдите ученика, группу или материал';

export function CabinetSearch() {
  const navigate = useNavigate();
  const { data: courses } = useQuery(coursesQuery);
  const { data: directory } = useDirectoryQuery();
  const students = directory?.students ?? [];
  const groups = directory?.groups ?? [];
  const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
  const actions: SpotlightActionData[] = [
    ...navigation.map(({ path, label, icon }) => ({
      id: path,
      label,
      description: 'Раздел кабинета',
      leftSection: <AssetIcon name={icon} />,
      onClick: () => navigate(path),
    })),
    ...students.filter(({ archived }) => !archived).map(({ id, name, subject, grade }) => ({
      id,
      label: name,
      description: `Ученик · ${subject} · ${grade} класс`,
      leftSection: <AssetIcon name="users" />,
      onClick: () => navigate(`/students?item=${id}`),
    })),
    ...groups.map(({ id, name, subject }) => ({
      id,
      label: name,
      description: `Группа · ${subject}`,
      leftSection: <AssetIcon name="users" />,
      onClick: () => navigate(`/students?tab=groups&item=${id}`),
    })),
    ...(courses ?? []).map(({ id, title, subject, direction }) => ({
      id,
      label: title,
      description: `Курс · ${subject} · ${direction}`,
      leftSection: <AssetIcon name="book" />,
      onClick: () => navigate(`/materials/courses/${id}`),
    })),
  ];

  return (
    <>
      <UnstyledButton className={styles.trigger} onClick={spotlight.open} aria-label="Поиск по кабинету"
        aria-keyshortcuts={isApple ? 'Meta+K' : 'Control+K'}>
        <Group wrap="nowrap" gap={10}>
          <AssetIcon name="search" />
          <Text c="dimmed" size="sm" flex={1} truncate>{placeholder}</Text>
          <Kbd className={styles.shortcut}>{isApple ? '⌘ K' : 'Ctrl K'}</Kbd>
        </Group>
      </UnstyledButton>
      <Spotlight
        title="Поиск по кабинету"
        actions={actions}
        nothingFound="Ничего не найдено"
        highlightQuery
        filter={(query, actions) => actions.filter((action) =>
          'label' in action && matchesSearch(query, action.label ?? '', action.description ?? '')
        )}
        searchProps={{ 'aria-label': 'Поисковый запрос', placeholder, leftSection: <AssetIcon name="search" /> }}
      />
    </>
  );
}
