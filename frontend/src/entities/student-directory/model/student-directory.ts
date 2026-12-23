import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/shared/api/http";

export type StudentInput = {
  name: string;
  phone: string;
  telegram: string;
  parent: string;
  parentPhone: string;
  parentTelegram: string;
  subject: string;
  grade: string;
  course: string;
  price: string;
  format: string;
  duration: string;
  notes?: string;
  login?: string;
};

export type Student = StudentInput & {
  id: string;
  login: string;
  parentLogin: string;
  utcOffsetMinutes: number;
  correctness: number | null;
  paymentDebt: number;
  homeworkDebt: number;
  archived: boolean;
};

export type StudyGroup = {
  id: string;
  name: string;
  subject: string;
  course: string;
  memberIds: string[];
};
export type TemporaryAccess = {
  role: "STUDENT" | "PARENT";
  login: string;
  temporaryPassword: string | null;
};

const directoryQuery = queryOptions({
  queryKey: ["directory"],
  queryFn: () =>
    api<{ students: Student[]; groups: StudyGroup[] }>("directory"),
  staleTime: 30_000,
  retry: false,
});

export function useDirectoryQuery(enabled = true) {
  return useQuery({ ...directoryQuery, enabled });
}

export function useStudentDirectory() {
  const client = useQueryClient();
  const query = useDirectoryQuery();
  const refresh = () => client.invalidateQueries(directoryQuery);
  const createStudent = useMutation({
    mutationFn: ({ id, ...input }: StudentInput & { id?: string }) =>
      api<{ student: Student; credentials: TemporaryAccess[] }>(
        id ? "directory/students/" + id : "directory/students",
        id ? "PUT" : "POST",
        input,
      ),
    onSuccess: () =>
      Promise.all([
        refresh(),
        client.invalidateQueries({ queryKey: ["finance"] }),
      ]),
  });
  const saveGroup = useMutation({
    mutationFn: ({ id, ...group }: Omit<StudyGroup, "id"> & { id?: string }) =>
      api<StudyGroup>(
        id ? `directory/groups/${id}` : "directory/groups",
        id ? "PUT" : "POST",
        group,
      ),
    onSuccess: refresh,
  });
  const archive = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api(`directory/students/${id}/archive`, "PUT", { archived }),
    onSuccess: () =>
      Promise.all([
        refresh(),
        client.invalidateQueries({ queryKey: ["finance"] }),
        client.invalidateQueries({ queryKey: ["calendar"] }),
      ]),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`directory/students/${id}`, "DELETE"),
    onSuccess: () =>
      Promise.all([
        refresh(),
        client.invalidateQueries({ queryKey: ["finance"] }),
        client.invalidateQueries({ queryKey: ["calendar"] }),
      ]),
  });
  const resetAccess = useMutation({
    mutationFn: ({ id, role }: { id: string; role: TemporaryAccess["role"] }) =>
      api<TemporaryAccess>(`directory/students/${id}/credentials`, "POST", {
        role,
      }),
    onSuccess: refresh,
  });
  const viewAccess = useMutation({
    mutationFn: (id: string) =>
      api<TemporaryAccess[]>(`directory/students/${id}/credentials`),
  });

  return {
    query,
    createStudent,
    saveGroup,
    archive,
    remove,
    resetAccess,
    viewAccess,
    students: query.data?.students ?? [],
    groups: query.data?.groups ?? [],
  };
}
