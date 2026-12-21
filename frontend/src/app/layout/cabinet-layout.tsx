import { useEffect } from "react";
import { ActionIcon, Box, Drawer } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { Outlet, useLocation } from "react-router";
import { CabinetSearch } from "@/features/cabinet-search";
import { Notifications } from "@/features/notifications";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { Sidebar } from "./sidebar";
import styles from "./cabinet-layout.module.css";

export function CabinetLayout({ family = false }: { family?: boolean }) {
  const [opened, { open, close }] = useDisclosure();
  const { key, pathname } = useLocation();
  const parent = pathname.startsWith("/parent");
  useEffect(() => {
    if (!family) return;
    const original = document.title;
    document.title = parent
      ? "Элемент — кабинет родителя"
      : "Элемент — кабинет ученика";
    return () => {
      document.title = original;
    };
  }, [family, parent]);
  const notificationsPage = [
    "/notifications",
    "/student/notifications",
    "/parent/notifications",
  ].includes(pathname);

  return (
    <Box className={styles.layout}>
      <Box component="aside" className={styles.sidebar}>
        <Sidebar />
      </Box>
      <Box className={styles.workspace}>
        <Box
          component="header"
          className={styles.toolbar}
          data-family={family || undefined}
          data-home={pathname === "/" || undefined}
          data-notifications-page={notificationsPage || undefined}
        >
          <ActionIcon
            className={styles.mobileNav}
            size={44}
            variant="white"
            radius="xl"
            onClick={open}
            aria-label="Открыть навигацию"
          >
            <AssetIcon name="dashboard" />
          </ActionIcon>
          {!family && pathname === "/" && <CabinetSearch />}
          <Notifications key={key} />
        </Box>
        <Box component="main">
          <Outlet />
        </Box>
      </Box>
      <Drawer
        opened={opened}
        onClose={close}
        title="Навигация"
        size={244}
        closeButtonProps={{ "aria-label": "Закрыть навигацию" }}
        styles={{
          content: { background: "var(--element-surface)" },
          header: { background: "var(--mantine-color-white)" },
        }}
      >
        <Sidebar onNavigate={close} />
      </Drawer>
    </Box>
  );
}
