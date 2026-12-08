import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type ReadState = {
  readIds: string[];
  markRead: (ids: string[]) => void;
};

export const useReadNotifications = create<ReadState>()(
  persist(
    (set) => ({
      readIds: [],
      markRead: (ids) => set(({ readIds }) => ({ readIds: [...new Set([...readIds, ...ids])] })),
    }),
    { name: 'element-read-notifications' },
  ),
);
