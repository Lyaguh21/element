import { Anchor, Group } from "@mantine/core";
import { Link } from "react-router";

const legalUrl =
  import.meta.env.VITE_LEGAL_URL || "https://lyaguh21.github.io/element/legal";

export function LegalLinks({ inCabinet = false }: { inCabinet?: boolean }) {
  return (
    <Group component="nav" aria-label="Правовая информация" gap="md">
      <Anchor href={legalUrl + "#privacy"} size="xs" c="dimmed">
        Персональные данные
      </Anchor>
      <Anchor href={legalUrl + "#cookies"} size="xs" c="dimmed">
        Cookie
      </Anchor>
      <Anchor href={legalUrl + "#subscription"} size="xs" c="dimmed">
        Подписка и возврат
      </Anchor>
      {inCabinet && (
        <Anchor
          component={Link}
          to="/support?topic=privacy"
          size="xs"
          c="dimmed"
        >
          Запрос о данных
        </Anchor>
      )}
    </Group>
  );
}
