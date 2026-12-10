import { Group, Kbd, Text, UnstyledButton } from '@mantine/core';
import { Spotlight, spotlight } from '@mantine/spotlight';
import type { SpotlightActionData } from '@mantine/spotlight';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useStudentDirectory } from '@/entities/student-directory';
import { cabinetQuery } from '@/shared/api/cabinet';
import { navigation } from '@/shared/config/navigation';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { matchesSearch } from '../model/matches-search';
import styles from './cabinet-search.module.css';

const placeholder = 'Найдите ученика, группу или материал';

export function CabinetSearch() {
  const navigate = useNavigate();
  const { data } = useQuery(cabinetQuery);
  const students = useStudentDirectory((state) => state.students);
  const groups = useStudentDirectory((state) => state.groups);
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
    ...(data?.materials ?? []).map(({ id, title, description }) => ({
      id,
      label: title,
      description,
      leftSection: <AssetIcon name="book" />,
      onClick: () => navigate(`/materials?item=${id}`),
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
