import { createContext } from 'react';

export interface ToastMessage {
  id: number;
  text: string;
}

/** The messages showing right now, for a sheet to read out: see `Sheet`. */
export const ToastMessages = createContext<readonly ToastMessage[]>([]);
