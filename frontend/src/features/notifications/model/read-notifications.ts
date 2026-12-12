import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Notice = {
  id: string;
  title: string;
  description: string;
  to: string;
  date: string;
  kind: "work" | "calendar" | "payment";
};

type ReadState = {
  readIds: string[];
  history: Record<string, Notice[]>;
  markRead: (ids: string[]) => void;
  remember: (accountId: string, notices: Notice[]) => void;
};

export const useReadNotifications = create<ReadState>()(
  persist(
    (set) => ({
      readIds: [],
      history: {},
      markRead: (ids) =>
        set(({ readIds }) => ({ readIds: [...new Set([...readIds, ...ids])] })),
      remember: (accountId, notices) =>
        set((state) => {
          const previous = state.history[accountId] ?? [];
          const seen = new Set(previous.map(({ id }) => id));
          const added = notices.filter(({ id }) => !seen.has(id));
          if (!added.length) return state;
          const history = [...previous, ...added]
            .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
            .slice(0, 500);
          return { history: { ...state.history, [accountId]: history } };
        }),
    }),
    { name: "element-read-notifications" },
  ),
);
