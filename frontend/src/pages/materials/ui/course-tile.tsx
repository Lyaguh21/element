import {
  Badge,
  Group,
  Text,
  ThemeIcon,
  Title,
  Stack,
  UnstyledButton,
} from "@mantine/core";
import { Link } from "react-router";
import { AssetIcon } from "@/shared/ui/asset-icon";
import styles from "./materials.module.css";
export function CourseTile({
  course,
  to,
  details,
}: {
  course: import("@/entities/course").Metadata;
  to: string;
  details: React.ReactNode;
}) {
  return (
    <UnstyledButton component={Link} to={to} className={styles.tile}>
      <Stack gap={12}>
        <Group justify="space-between">
          <ThemeIcon size={44} radius={13} bg="var(--element-secondary)">
            <AssetIcon
              name={
                course.subject === "Биология"
                  ? "course-dna"
                  : course.subject === "Химия" && course.direction === "ЕГЭ"
                    ? "course-flask"
                    : "course-atom"
              }
            />
          </ThemeIcon>
          <Badge className={styles.badge}>{course.direction}</Badge>
        </Group>
        <Stack gap={2}>
          <Title order={2}>{course.title}</Title>
          <Text size="sm" c="dimmed">
            {details}
          </Text>
        </Stack>
        <Group justify="space-between">
          <Text size="sm" fw={500}>
            {course.subject}
          </Text>
          <AssetIcon name="chevron-right" />
        </Group>
      </Stack>
    </UnstyledButton>
  );
}
