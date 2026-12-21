import { OpenRouterSettings } from "@/shared/ui/openrouter-settings";
import { LegalLinks } from "@/shared/ui/legal-links";
import {
  ActionIcon,
  Badge,
  Button,
  Divider,
  Group,
  Image,
  Menu,
  Modal,
  NavLink,
  Paper,
  ScrollArea,
  Stack,
  Text,
  ThemeIcon,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, NavLink as RouterNavLink, useLocation } from "react-router";
import { homeFor, sessionQuery, useSignOut } from "@/entities/session";
import { teacherWorks } from "@/entities/work";
import { navigation } from "@/shared/config/navigation";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { TimeZoneSettings } from "./time-zone-settings";
import { TelegramSettings } from "@/features/telegram";
import { TutorNameSettings } from "./tutor-name-settings";
import styles from "./cabinet-layout.module.css";

export function Sidebar({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const { pathname } = useLocation();
  const { data: account } = useQuery(sessionQuery);
  const signOut = useSignOut();
  const [settings, setSettings] = useState(false);
  const role = account?.role ?? "TUTOR";
  const home = homeFor(role);
  const items =
    role === "TUTOR"
      ? navigation
      : role === "STUDENT"
        ? ([
            { path: home, label: "Главная", icon: "dashboard" },
            {
              path: "/student/schedule",
              label: "Расписание",
              icon: "calendar",
            },
            { path: "/student/materials", label: "Материалы", icon: "book" },
            { path: "/student/works", label: "Работы", icon: "checkbox" },
            { path: "/student/progress", label: "Прогресс", icon: "analytics" },
          ] as const)
        : ([
            { path: home, label: "Главная", icon: "dashboard" },
            { path: "/parent/schedule", label: "Расписание", icon: "calendar" },
            {
              path: "/parent/finances",
              label: "Оплата занятий",
              icon: "wallet",
            },
            { path: "/parent/progress", label: "Прогресс", icon: "analytics" },
          ] as const);
  const { data: works } = useQuery({
    ...teacherWorks,
    enabled: role === "TUTOR",
  });
  const waiting =
    works?.filter(({ submittedAt, reviewedAt }) => submittedAt && !reviewedAt)
      .length ?? 0;

  return (
    <Stack className={styles.sidebarContent} justify="space-between">
      <Stack gap={24}>
        <Group justify="space-between" gap={4} wrap="nowrap">
          <Group
            renderRoot={(props) => (
              <Link {...props} to={home} onClick={onNavigate} />
            )}
            className={styles.brand}
            gap={10}
            pl={4}
            wrap="nowrap"
          >
            <Image src="/assets/logo.svg" alt="" w={40} h={40} />
            <Text component="span" className={styles.wordmark}>
              Элемент
            </Text>
          </Group>
          {onClose && (
            <ActionIcon
              size={36}
              variant="subtle"
              aria-label="Закрыть навигацию"
              onClick={onClose}
            >
              <IconX size={20} aria-hidden />
            </ActionIcon>
          )}
        </Group>
        <Stack component="nav" aria-label="Основная навигация" gap={8}>
          {items.map((item) => (
            <NavLink
              key={item.path}
              component={RouterNavLink}
              to={item.path}
              end
              onClick={onNavigate}
              active={
                pathname === item.path ||
                (item.path === "/student/works"
                  ? pathname.startsWith("/student/work/")
                  : !["/", "/parent", "/student"].includes(item.path) &&
                    pathname.startsWith(item.path + "/"))
              }
              label={item.label}
              leftSection={
                <Image
                  src={`/assets/nav-${item.icon}.svg`}
                  alt=""
                  w={20}
                  h={20}
                />
              }
              rightSection={
                item.path === "/assignments" &&
                waiting > 0 && (
                  <Badge className={styles.counter}>{waiting}</Badge>
                )
              }
              classNames={{
                root: styles.navLink,
                label: styles.navLabel,
                section: styles.navSection,
              }}
            />
          ))}
        </Stack>
      </Stack>
      <Stack gap={16}>
        <Divider />
        <Menu width="target" position="top-start" withinPortal>
          <Menu.Target>
            <UnstyledButton className={styles.account}>
              <Group className={styles.accountSummary} gap={10} wrap="nowrap">
                <ThemeIcon size={36} bg="var(--element-surface)" radius="xl">
                  <AssetIcon name="user" />
                </ThemeIcon>
                <Stack gap={2} flex={1} miw={0} ta="left">
                  <Text fw={500} size="sm" truncate>
                    {account?.name}
                  </Text>
                  <Text c="dimmed" size="xs">
                    {role === "STUDENT"
                      ? "Ученик"
                      : role === "PARENT"
                        ? "Родитель"
                        : "Репетитор"}
                  </Text>
                </Stack>
                <AssetIcon name="chevron-down" />
              </Group>
            </UnstyledButton>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => setSettings(true)}>Настройки</Menu.Item>
            <Menu.Item
              color="red"
              disabled={signOut.isPending}
              onClick={() => signOut.mutate()}
            >
              Выйти
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
        {signOut.error && (
          <Text role="alert" size="xs" c="red.9">
            {signOut.error.message}
          </Text>
        )}
      </Stack>
      {settings && (
        <Modal
          opened
          centered
          title="Настройки"
          size="lg"
          radius="xl"
          padding="lg"
          classNames={{
            content: styles.settingsContent,
            header: styles.settingsHeader,
            title: styles.settingsTitle,
          }}
          scrollAreaComponent={ScrollArea.Autosize}
          closeButtonProps={{ "aria-label": "Закрыть настройки" }}
          onClose={() => setSettings(false)}
        >
          <Stack gap="sm">
            {account?.role === "TUTOR" && (
              <Paper className={styles.settingsSection}>
                <Stack gap="sm">
                  <Title order={3} size="h4">
                    Профиль
                  </Title>
                  <TutorNameSettings name={account.name} />
                </Stack>
              </Paper>
            )}
            <Paper className={styles.settingsSection}>
              <Stack gap="sm">
                <Title order={3} size="h4">
                  Часовой пояс
                </Title>
                <TimeZoneSettings />
              </Stack>
            </Paper>
            {(role === "TUTOR" || role === "STUDENT" || role === "PARENT") && (
              <Paper className={styles.settingsSection}>
                <Stack gap="sm">
                  <Title order={3} size="h4">
                    Уведомления в Telegram
                  </Title>
                  <TelegramSettings />
                </Stack>
              </Paper>
            )}
            <Paper className={styles.settingsSection}>
              <Group justify="space-between">
                <Title order={3} size="h4">
                  Поддержка
                </Title>
                <Button
                  variant="light"
                  w="fit-content"
                  component={Link}
                  to="/support"
                  onClick={() => {
                    setSettings(false);
                    onNavigate?.();
                  }}
                >
                  Сообщить об ошибке
                </Button>
              </Group>
            </Paper>
            {role === "TUTOR" && (
              <Paper className={styles.settingsSection}>
                <OpenRouterSettings />
              </Paper>
            )}
            <LegalLinks inCabinet />
          </Stack>
        </Modal>
      )}
    </Stack>
  );
}
