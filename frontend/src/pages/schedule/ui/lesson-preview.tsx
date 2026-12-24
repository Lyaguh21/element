import { IconPencil, IconTrash } from "@tabler/icons-react";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  CloseButton,
  Divider,
  Group,
  Popover,
  ScrollArea,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  formatMoney,
  remainingAmount,
  updateLedger,
  type LedgerRow,
} from "@/entities/finance";
import {
  useCalendarChanges,
  type CalendarOccurrence,
} from "@/entities/calendar";
import { wallTime } from "@/shared/config/time-zone";
import { AssetIcon } from "@/shared/ui/asset-icon";
import styles from "./schedule.module.css";

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
type Member = { id: string; name: string; price: string };

export function LessonPreview({
  item,
  rows,
  recipient,
  members,
  price,
  ready,
  compact,
  offset,
  opened,
  onOpen,
  onClose,
  onEdit,
  onStudent,
  activeStudent,
}: {
  item: CalendarOccurrence;
  rows: LedgerRow[];
  recipient?: string;
  members: Member[];
  price?: string;
  ready: boolean;
  compact: boolean;
  offset: number;
  opened: boolean;
  onOpen: () => void;
  onClose: () => void;
  onEdit: () => void;
  onStudent: (id: string) => void;
  activeStudent: boolean;
}) {
  const notify = useActionNotification();
  const client = useQueryClient();
  const { cancel } = useCalendarChanges();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const stopClosing = () => clearTimeout(closeTimer.current);
  const scheduleClose = () => {
    stopClosing();
    if (!confirmDelete && !cancel.isPending)
      closeTimer.current = setTimeout(onClose, 250);
  };
  const payment = useMutation({
    mutationFn: (row: LedgerRow) =>
      updateLedger(row, {
        action: "payment",
        value: row.chargeKopecks,
        paidAt: new Date().toISOString(),
        payer: row.payer,
      }),
    onSuccess: () => notify("Оплата отмечена"),
    onSettled: () => client.invalidateQueries({ queryKey: ["finance"] }),
  });
  const start = Date.parse(item.date);
  const end = start + item.lesson.duration * 60_000;
  const now = Date.now();
  const finished = end <= now;
  const outstanding =
    finished && ready && item.lesson.kind !== "trial"
      ? rows.filter((row) => remainingAmount(row) > 0)
      : [];
  const group = item.lesson.kind === "group";
  const trial = item.lesson.kind === "trial";
  const name =
    recipient ?? (trial ? "Пробное занятие" : group ? "Группа" : "Ученик");
  const payable = rows.filter((row) => row.chargeKopecks > 0);
  const paid = payable.filter((row) => remainingAmount(row) <= 0).length;
  const total = finished ? payable.length : group ? members.length : 1;
  const groupCost =
    members.length && members.every((member) => member.price)
      ? members.reduce(
          (sum, member) => sum + Math.round(Number(member.price) * 100),
          0,
        )
      : null;
  const cost =
    finished && ready
      ? rows.reduce((sum, row) => sum + row.chargeKopecks, 0)
      : group
        ? groupCost
        : price
          ? Math.round(Number(price) * 100)
          : null;
  const settled = payable.length > 0 && paid === payable.length;
  const paymentStatus = trial
    ? "Бесплатно"
    : !finished
      ? "Оплата предстоит"
      : !ready
        ? "Нет данных"
        : !payable.length
          ? "Без начисления"
          : group
            ? `Оплатили ${paid} из ${total}`
            : settled
              ? "Оплачено"
              : "К оплате";
  const icon = trial
    ? "lesson-gift"
    : settled
      ? "lesson-paid"
      : "student-unpaid";
  const color = settled ? "green" : finished && payable.length ? "red" : "gray";
  const recurring = !!item.series || item.lesson.weekly;
  const time = `${timeFormat.format(wallTime(new Date(start), offset))}–${timeFormat.format(wallTime(new Date(end), offset))}`;
  const profilePath = group
    ? "/students?" +
      new URLSearchParams({ tab: "groups", item: item.lesson.recipient })
    : "/students/" + item.lesson.recipient;
  const people =
    finished && rows.length
      ? rows.map(({ studentId, student }) => ({ id: studentId, name: student }))
      : members;

  function close() {
    stopClosing();
    setConfirmDelete(false);
    onClose();
  }

  function removeLesson(series: boolean) {
    cancel.mutate(
      { id: item.lesson.id, originalAt: !series && item.series ? item.originalAt : undefined },
      { onSuccess: () => {
        notify(series ? "Будущие занятия серии отменены" : "Занятие удалено");
        close();
      } },
    );
  }

  return (
    <Popover
      opened={opened}
      onDismiss={close}
      position="right-start"
      offset={8}
      shadow="md"
      width={454}
      withinPortal
      returnFocus={false}
    >
      <Popover.Target>
        <Stack
          className={styles.eventContent}
          gap={2}
          onMouseEnter={() => {
            stopClosing();
            onOpen();
          }}
          onMouseLeave={scheduleClose}
        >
          {!compact && (
            <Text fz={11} lh={1.2} c="dimmed" className={styles.eventTime}>
              {time}
            </Text>
          )}
          <Text fz={12} lh={1.2} fw={500} truncate>
            {name}
          </Text>
          <Group
            className={styles.eventIcons}
            mt={compact ? undefined : "auto"}
            gap={4}
            wrap="nowrap"
            miw={0}
          >
            <Box aria-label={paymentStatus} title={paymentStatus}>
              <AssetIcon name={icon} />
            </Box>
            {group && total > 0 && (
              <Text size="xs" lh={1} title={paymentStatus}>
                {paid}/{total}
              </Text>
            )}
            {recurring && (
              <Box
                ml="auto"
                aria-label="Повторяется каждую неделю"
                title="Повторяется каждую неделю"
              >
                <AssetIcon name="lesson-repeat" />
              </Box>
            )}
          </Group>
        </Stack>
      </Popover.Target>
      <Popover.Dropdown
        className={styles.lessonPopover}
        p={24}
        onMouseEnter={stopClosing}
        onMouseLeave={scheduleClose}
        onClick={(event) => event.stopPropagation()}
      >
        <Stack gap={16}>
          <Group wrap="nowrap" justify="space-between" align="start">
            <Stack gap={4} miw={0}>
              <Text size="xs" c="dimmed">
                Расписание ·{" "}
                {trial ? "Пробное" : group ? "Группа" : "Индивидуально"}
              </Text>
              <Title order={2} size="h3" style={{ overflowWrap: "anywhere" }}>
                {item.lesson.title || name}
              </Title>
            </Stack>
            <Group gap={4} wrap="nowrap">
              <ActionIcon
                variant="light"
                size={32}
                disabled={payment.isPending || cancel.isPending}
                aria-label="Редактировать занятие"
                title="Редактировать занятие"
                onClick={() => {
                  close();
                  onEdit();
                }}
              >
                <IconPencil size={17} />
              </ActionIcon>
              <ActionIcon
                variant="light"
                color="red"
                size={32}
                aria-label="Удалить занятие"
                title="Удалить занятие"
                disabled={payment.isPending || cancel.isPending}
                onClick={() => setConfirmDelete(true)}
              >
                <IconTrash size={17} />
              </ActionIcon>
              <CloseButton
                className={styles.secondary}
                size={32}
                radius={12}
                aria-label="Закрыть окно занятия"
                onClick={close}
              />
            </Group>
          </Group>
          <Divider />
          {!trial &&
            (group ? (
              <Detail icon="users" label="Участники">
                {group && people.length > 0 && (
                  <ScrollArea.Autosize mah={146} offsetScrollbars>
                    <Stack gap={5} mt={4}>
                      {people.map((person) => (
                        <Group
                          key={person.id}
                          justify="space-between"
                          wrap="nowrap"
                        >
                          {members.some(({ id }) => id === person.id) ? (
                            <Button variant="subtle" size="compact-sm" px={0} onClick={() => {
                              close();
                              onStudent(person.id);
                            }}>{person.name}</Button>
                          ) : <Text size="sm">{person.name}</Text>}
                          <ActionIcon
                            component={Link}
                            to={`/students/${person.id}`}
                            size={28}
                            radius={9}
                            aria-label={`Открыть профиль: ${person.name}`}
                          >
                            <AssetIcon name="student-preview" />
                          </ActionIcon>
                        </Group>
                      ))}
                    </Stack>
                  </ScrollArea.Autosize>
                )}
              </Detail>
            ) : (
              <Stack gap={4}>
                <Text size="xs" c="dimmed">
                  Ученик
                </Text>
                {activeStudent ? (
                  <Button variant="subtle" size="compact-sm" w="fit-content" px={0} onClick={() => {
                    close();
                    onStudent(item.lesson.recipient);
                  }}>{name}</Button>
                ) : <Text
                  component={Link}
                  to={profilePath}
                  fw={600}
                  size="sm"
                  c="inherit"
                >
                  {name}
                </Text>}
              </Stack>
            ))}
          <Stack gap={4}>
            <Text size="xs" c="dimmed">
              {finished ? "Проведено" : "Дата и время"}
            </Text>
            <Text size="sm" fw={600}>
              {dateFormat
                .format(wallTime(new Date(start), offset))
                .replace(/\s*г\.$/, "")}{" "}
              · {time}
            </Text>
          </Stack>
          <Group justify="space-between" gap={8}>
            <Text size="lg" fw={600}>
              {trial ? formatMoney(0) : cost === null ? "—" : formatMoney(cost)}
            </Text>
            <Badge variant="light" color={color} tt="none" fw={500}>
              {paymentStatus}
            </Badge>
          </Group>
          {(payment.error || cancel.error) && (
            <Alert color="red" role="alert">
              {(payment.error ?? cancel.error)?.message}
            </Alert>
          )}
          <Divider />
          {confirmDelete ? (
            <Stack gap={8}>
              <Text size="sm">
                Удалить это занятие{recurring ? " из расписания серии" : ""}?
              </Text>
              <Group grow>
                <Button
                  variant="light"
                  onClick={() => setConfirmDelete(false)}
                  disabled={cancel.isPending}
                >
                  Отмена
                </Button>
                <Button
                  color="red.9"
                  loading={cancel.isPending}
                  onClick={() => removeLesson(false)}
                >
                  Удалить занятие
                </Button>
              </Group>
              {recurring && (
                <Button color="red" variant="light" disabled={cancel.isPending} onClick={() => removeLesson(true)}>
                  Отменить все будущие занятия серии
                </Button>
              )}
            </Stack>
          ) : (
            <>
              {outstanding.length > 0 && (
                <ScrollArea.Autosize mah={190}>
                  <Stack gap={10}>
                    {outstanding.map((row) => (
                      <Stack key={row.id} gap={5}>
                        {group && (
                          <Text fw={500} size="sm">
                            {row.student} · {formatMoney(remainingAmount(row))}
                          </Text>
                        )}
                        <Button
                          fullWidth
                          h={44}
                          bg="var(--element-ink)"
                          disabled={payment.isPending}
                          loading={
                            payment.isPending &&
                            payment.variables?.id === row.id
                          }
                          onClick={() => payment.mutate(row)}
                        >
                          Отметить оплаченным
                        </Button>
                      </Stack>
                    ))}
                  </Stack>
                </ScrollArea.Autosize>
              )}
              {!trial && !outstanding.length && (
                <Button
                  component={Link}
                  to={profilePath}
                  rightSection={<AssetIcon name="lesson-external" />}
                >
                  Открыть профиль
                </Button>
              )}
            </>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

function Detail({
  icon,
  label,
  children,
}: {
  icon: "user" | "users" | "lesson-date" | "lesson-cash";
  label: string;
  children: ReactNode;
}) {
  return (
    <Group gap={12} align="start" wrap="nowrap">
      <Box className={styles.lessonDetailIcon}>
        <AssetIcon name={icon} />
      </Box>
      <Stack flex={1} miw={0} gap={4}>
        <Text size="xs" c="dimmed">
          {label}
        </Text>
        {children}
      </Stack>
    </Group>
  );
}
