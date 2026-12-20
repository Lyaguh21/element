import {
  Alert,
  Anchor,
  Button,
  FileInput,
  Group,
  Image,
  Modal,
  Paper,
  ScrollArea,
  Stack,
  Text,
} from "@mantine/core";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/shared/api/http";

type Attachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  position: number;
};
const accept = "image/jpeg,image/png,image/webp,application/pdf";

function Preview({
  file,
  src,
  close,
}: {
  file: Attachment;
  src: string;
  close: () => void;
}) {
  const [angle, setAngle] = useState(0);
  const [zoom, setZoom] = useState(false);
  return (
    <Modal opened centered size="xl" title={file.name} onClose={close}>
      <Stack gap={12}>
        <Group>
          <Button
            variant="light"
            onClick={() => setAngle((value) => (value + 90) % 360)}
          >
            Повернуть
          </Button>
          <Button variant="light" onClick={() => setZoom(!zoom)}>
            {zoom ? "Уменьшить" : "Увеличить"}
          </Button>
          <Anchor href={src} download={file.name}>
            Скачать
          </Anchor>
        </Group>
        <ScrollArea h={450}>
          <Image
            src={src}
            alt={file.name}
            fit="contain"
            miw={zoom ? 960 : 0}
            maw={zoom ? undefined : "100%"}
            mah={zoom ? undefined : 440}
            style={{ rotate: angle + "deg" }}
          />
        </ScrollArea>
      </Stack>
    </Modal>
  );
}

export function attachmentQuery(deliveryId: string, teacher = false) {
  const path = `work/${teacher ? "deliveries" : "student"}/${deliveryId}/files`;
  return queryOptions({
    queryKey: ["work-files", path] as const,
    queryFn: () => api<Attachment[]>(path),
    retry: false,
  });
}

export function WorkAttachments({
  deliveryId,
  position,
  teacher = false,
  editable = false,
  onBusy,
}: {
  deliveryId: string;
  position: number;
  teacher?: boolean;
  editable?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const client = useQueryClient();
  const options = attachmentQuery(deliveryId, teacher);
  const key = options.queryKey;
  const path = key[1];
  const [picker, setPicker] = useState(0);
  const [preview, setPreview] = useState<Attachment>();
  const query = useQuery(options);
  const found = (query.data ?? []).filter((file) => file.position === position);
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      setPicker((n) => n + 1);
      if (files.length + found.length > 10)
        throw new Error("К одному вопросу можно приложить до 10 файлов");
      for (const file of files) {
        if (file.size > 15 * 1024 * 1024)
          throw new Error("Файл больше 15 МБ: " + file.name);
        const params = new URLSearchParams({
          name: file.name,
          position: String(position),
        });
        await api<Attachment>(
          path + "?" + params,
          "POST",
          file,
          "application/octet-stream",
        );
      }
    },
    onMutate: () => onBusy?.(true),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: key });
      onBusy?.(false);
    },
  });
  const remove = useMutation({
    mutationFn: (file: Attachment) => api(path + "/" + file.id, "DELETE"),
    onMutate: () => onBusy?.(true),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: key });
      onBusy?.(false);
    },
  });
  const error = query.error ?? upload.error ?? remove.error;
  const busy = upload.isPending || remove.isPending;
  const url = (file: Attachment) => "/api/" + path + "/" + file.id;
  return (
    <Stack gap={8}>
      {query.isPending && (
        <Text role="status" size="sm">
          Загружаем список файлов…
        </Text>
      )}
      {error && (
        <Alert color="red" role="alert">
          {error.message}
        </Alert>
      )}
      {query.isSuccess && !found.length && !editable && (
        <Text size="sm" c="dimmed">
          Файлы не приложены.
        </Text>
      )}
      {found.map((file) => (
        <Paper p={8} key={file.id}>
          <Group justify="space-between">
            {file.mime.startsWith("image/") ? (
              <Button variant="subtle" px={4} onClick={() => setPreview(file)}>
                {file.name}
              </Button>
            ) : (
              <Anchor href={url(file)} download={file.name} size="sm">
                {file.name}
              </Anchor>
            )}
            {editable && (
              <Button
                color="red"
                variant="subtle"
                disabled={busy}
                onClick={() => remove.mutate(file)}
                aria-label={"Удалить " + file.name}
              >
                Удалить
              </Button>
            )}
          </Group>
        </Paper>
      ))}
      {editable && (
        <Stack gap={6}>
          <FileInput
            flex={1}
            multiple
            key={picker}
            label="Прикрепите решение"
            placeholder="Выберите фото или PDF"
            description="До 10 файлов по 15 МБ. Загрузка начнётся после выбора."
            accept={accept}
            value={[]}
            onChange={(files) => {
              if (files.length && !busy) upload.mutate(files);
            }}
            disabled={busy || query.isPending || found.length >= 10}
          />
          {upload.isPending && (
            <Text size="sm" role="status">
              Загружаем решение…
            </Text>
          )}
        </Stack>
      )}
      {preview && (
        <Preview
          file={preview}
          src={url(preview)}
          close={() => setPreview(undefined)}
        />
      )}
    </Stack>
  );
}
