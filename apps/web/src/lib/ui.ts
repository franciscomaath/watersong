import { create } from 'zustand'

export const useUi = create<{ queueOpen: boolean; setQueueOpen: (v: boolean) => void }>((set) => ({
  queueOpen: false,
  setQueueOpen: (queueOpen) => set({ queueOpen }),
}))
