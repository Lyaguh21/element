import { useEffect } from "react";
import { Anchor, ActionIcon, Box, Drawer } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { Outlet, useLocation } from "react-router";
import { CabinetSearch } from "@/features/cabinet-search";
import { Notifications } from "@/features/notifications";
import { IconMenu2 } from "@tabler/icons-react";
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
      <Anchor href="#main-content" className={styles.skipLink}>
        К основному содержимому
      </Anchor>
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
            <IconMenu2 size={22} aria-hidden />
          </ActionIcon>
          {!family && pathname === "/" && <CabinetSearch />}
          <Notifications key={key} />
        </Box>
        <Box component="main" id="main-content" tabIndex={-1}>
          <Outlet />
        </Box>
      </Box>
      <Drawer.Root
        opened={opened}
        onClose={close}
        size={244}
        position="left"
        classNames={{
          content: styles.mobileDrawer,
          body: styles.mobileDrawerBody,
        }}
      >
        <Drawer.Overlay />
        <Drawer.Content aria-label="Навигация">
          <Drawer.Body>
            <Sidebar onNavigate={close} onClose={close} />
          </Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
    </Box>
  );
}
