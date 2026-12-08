export type { AuthResponse, Member, RegisterPendingResponse, User } from '../types'

export interface RegisterPayload {
  full_name: string
  email: string
  password: string
  phone: string
  address?: string
}
