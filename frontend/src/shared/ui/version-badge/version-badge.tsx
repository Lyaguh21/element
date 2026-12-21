import { VERSION_APP } from "@/shared/config/info";
import { Badge } from "@mantine/core";

export default function VersionBadge() {
  return (
    <Badge
      className="version-badge"
      variant="filled"
      color="ink"
      size="sm"
      tt="none"
    >
      {`v ${VERSION_APP}`}
    </Badge>
  );
}
