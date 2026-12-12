import { notifications } from "@mantine/notifications";
import { useCallback } from "react";

export function useActionNotification() {
  return useCallback(
    (message: string, status: "success" | "error" = "success") => {
      notifications.show({
        message,
        color: status === "success" ? "teal" : "red",
        autoClose: status === "success" ? 4000 : 6500,
        closeButtonProps: { "aria-label": "Закрыть уведомление" },
      });
    },
    [],
  );
}
