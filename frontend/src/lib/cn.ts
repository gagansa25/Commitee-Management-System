import clsx, { type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Merge classes and let later utilities win over the component defaults. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
