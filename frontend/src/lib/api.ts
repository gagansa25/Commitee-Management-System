import axios, { AxiosError } from 'axios'

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('msb_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (
      error.response?.status === 401 &&
      localStorage.getItem('msb_token') &&
      !error.config?.url?.includes('/auth/login')
    ) {
      localStorage.removeItem('msb_token')
      window.dispatchEvent(new Event('msb:auth-expired'))
    }
    return Promise.reject(error)
  },
)

export function assetUrl(path: string | null | undefined): string {
  if (!path) return ''
  if (path.startsWith('http')) return path
  return `${API_BASE}${path}`
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail
        .map((item: { msg?: string; loc?: string[] }) => item.msg || 'Invalid value')
        .join(', ')
    }
    if (error.code === 'ERR_NETWORK') {
      return 'Cannot reach the server. Please make sure the FastAPI backend is running.'
    }
    return error.message
  }
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export async function downloadReport(
  path: string,
  filename: string,
): Promise<void> {
  const response = await api.get(path, { responseType: 'blob' })
  const blobUrl = URL.createObjectURL(response.data)
  const anchor = document.createElement('a')
  anchor.href = blobUrl
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(blobUrl)
}
