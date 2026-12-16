import { create } from 'zustand'

/** Mantém o assistente na tela depois que o servidor marca a primeira execução como concluída. */
export const useWizard = create<{ active: boolean }>(() => ({ active: false }))
