import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  Alert,
  Box,
  Button,
  Group,
  Image,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { homeFor, sessionQuery, useSignOut } from "@/entities/session";
import { api } from "@/shared/api/http";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { TutorsPanel } from "./tutors-panel";
import { BugsPanel } from "./bugs-panel";
import styles from "./admin.module.css";

export function AdminPage({ support = false }: { support?: boolean }) {
  const notify = useActionNotification();
  const [section, setSection] = useState("tutors");
  const { data: account } = useQuery(sessionQuery);
  const signOut = useSignOut();
  const report = useMutation({
    mutationFn: (body: { title: string; description: string }) =>
      api("bug-reports", "POST", body),
  });

  return (
    <Box component="main" className={styles.page}>
      <Stack gap={24}>
        <Group justify="space-between">
          <Group component="header" gap={10}>
            <Image src="/assets/logo.svg" w={40} h={40} alt="" />
            <Title order={1}>
              {support ? "Поддержка" : "Администрирование"}
            </Title>
          </Group>
          <Group gap={8}>
            {support && account && (
              <Button
                component={Link}
                to={homeFor(account.role)}
                variant="subtle"
              >
                Кабинет
              </Button>
            )}
            <Button
              variant="subtle"
              onClick={() => signOut.mutate()}
              loading={signOut.isPending}
            >
              Выйти
            </Button>
          </Group>
        </Group>
        {signOut.isError && (
          <Alert color="red" role="alert">
            {signOut.error.message}
          </Alert>
        )}
        {support ? (
          <Box className={styles.supportLayout}>
            <Paper className={styles.supportIntro}>
              <Stack h="100%" justify="space-between" gap={36}>
                <Image src="/assets/nav-checkbox.svg" alt="" w={28} h={28} />
                <Stack gap={10}>
                  <Title order={2} size="h1">
                    Что пошло не так?
                  </Title>
                  <Text size="sm" maw={340}>
                    Укажите раздел кабинета и шаги, на которых появилась ошибка.
                    Это поможет нам её повторить.
                  </Text>
                </Stack>
              </Stack>
            </Paper>
            <Paper className={styles.formCard}>
              <Stack
                gap={16}
                renderRoot={(props) => (
                  <form
                    {...props}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = event.currentTarget;
                      const values = new FormData(form);
                      report.mutate(
                        {
                          title: String(values.get("title")).trim(),
                          description: String(values.get("description")).trim(),
                        },
                        {
                          onSuccess: () => {
                            form.reset();
                            notify("Баг-репорт отправлен");
                          },
                        },
                      );
                    }}
                  />
                )}
              >
                <Title order={2}>Сообщить об ошибке</Title>
                <TextInput
                  size="md"
                  name="title"
                  label="Что произошло?"
                  placeholder="Например, не сохраняется занятие"
                  required
                  minLength={3}
                  maxLength={140}
                />
                <Textarea
                  size="md"
                  name="description"
                  label="Шаги и ожидаемый результат"
                  placeholder="Что вы нажали, какой результат ожидали и что появилось на экране?"
                  required
                  minLength={10}
                  maxLength={4000}
                  minRows={5}
                  autosize
                />
                {report.isError && (
                  <Alert color="red" role="alert">
                    {report.error.message}
                  </Alert>
                )}
                <Button
                  type="submit"
                  rightSection={<AssetIcon name="chevron-right" />}
                  loading={report.isPending}
                >
                  Отправить обращение
                </Button>
              </Stack>
            </Paper>
          </Box>
        ) : (
          <>
            <SegmentedControl
              aria-label="Раздел администрирования"
              value={section}
              onChange={setSection}
              data={[
                { value: "tutors", label: "Репетиторы" },
                { value: "bugs", label: "Баг-репорты" },
              ]}
              classNames={{
                root: styles.segments,
                indicator: styles.indicator,
              }}
            />
            {section === "tutors" ? <TutorsPanel /> : <BugsPanel />}
          </>
        )}
      </Stack>
    </Box>
  );
}
