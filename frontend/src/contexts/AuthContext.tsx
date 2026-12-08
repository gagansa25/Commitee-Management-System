import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../lib/api'
import type {
  AuthResponse,
  Member,
  RegisterPayload,
  RegisterPendingResponse,
  User,
} from '../lib/auth-types'

interface AuthContextValue {
  user: User | null
  member: Member | null
  loading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<AuthResponse>
  register: (payload: RegisterPayload) => Promise<RegisterPendingResponse>
  logout: () => void
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)

  const applySession = useCallback((session: AuthResponse) => {
    localStorage.setItem('msb_token', session.access_token)
    setUser(session.user)
    setMember(session.member)
  }, [])

  const clearSession = useCallback(() => {
    localStorage.removeItem('msb_token')
    setUser(null)
    setMember(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!localStorage.getItem('msb_token')) {
      setLoading(false)
      return
    }
    try {
      const { data } = await api.get<AuthResponse>('/api/auth/me')
      setUser(data.user)
      setMember(data.member)
    } catch {
      clearSession()
    } finally {
      setLoading(false)
    }
  }, [clearSession])

  useEffect(() => {
    refreshProfile()
    const handleExpired = () => {
      clearSession()
    }
    window.addEventListener('msb:auth-expired', handleExpired)
    return () => window.removeEventListener('msb:auth-expired', handleExpired)
  }, [refreshProfile, clearSession])

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<AuthResponse>('/api/auth/login', { email, password })
      applySession(data)
      return data
    },
    [applySession],
  )

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const { data } = await api.post<RegisterPendingResponse>('/api/auth/register', payload)
      return data
    },
    [],
  )

  const logout = useCallback(() => {
    clearSession()
  }, [clearSession])

  const value = useMemo(
    () => ({
      user,
      member,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshProfile,
    }),
    [user, member, loading, login, register, logout, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
