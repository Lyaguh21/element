import { ActionIcon, Anchor, Breadcrumbs, Group, Text } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { Link } from "react-router";

type BreadcrumbLink = {
  label: string;
  to: string;
};

export function PageBreadcrumbs({
  parents,
  current,
}: {
  parents: [BreadcrumbLink, ...BreadcrumbLink[]];
  current: string;
}) {
  const parent = parents[parents.length - 1];

  return (
    <Group
      component="nav"
      aria-label="Хлебные крошки"
      gap={8}
      wrap="nowrap"
      align="flex-start"
    >
      <ActionIcon
        component={Link}
        to={parent.to}
        aria-label={"Назад · " + parent.label}
        variant="light"
        size={30}
        style={{ flexShrink: 0 }}
      >
        <IconArrowLeft size={17} aria-hidden />
      </ActionIcon>
      <Breadcrumbs
        separator="/"
        miw={0}
        mih={30}
        py={4}
        styles={{
          root: { flexWrap: "wrap", rowGap: 3 },
          breadcrumb: {
            minWidth: 0,
            whiteSpace: "normal",
            overflowWrap: "anywhere",
          },
          separator: { color: "var(--mantine-color-dimmed)" },
        }}
      >
        {parents.map(({ label, to }) => (
          <Anchor
            component={Link}
            to={to}
            key={to}
            c="dimmed"
            fw={600}
            size="sm"
            underline="hover"
          >
            {label}
          </Anchor>
        ))}
        <Text
          component="span"
          size="sm"
          fw={600}
          c="var(--element-ink)"
          aria-current="page"
        >
          {current}
        </Text>
      </Breadcrumbs>
    </Group>
  );
}
