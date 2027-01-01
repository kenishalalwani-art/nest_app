import { createContext, useContext } from 'react'

export interface ToastApi { push: (text: string, tone?: 'ok' | 'error') => void }
export const ToastContext = createContext<ToastApi>({ push: () => undefined })
export const useToast = (): ToastApi => useContext(ToastContext)
