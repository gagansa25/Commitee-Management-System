import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  formatCurrency,
  formatDate,
  formatMonthYear,
  translate,
  type Language,
} from '../lib/i18n'

interface LanguageContextValue {
  language: Language
  setLanguage: (language: Language) => void
  toggleLanguage: () => void
  t: (key: string, vars?: Record<string, string | number>) => string
  money: (value: number | string) => string
  date: (value: string) => string
  monthYear: (year: number, month: number) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('msb_language')
    return saved === 'or' ? 'or' : 'en'
  })

  useEffect(() => {
    localStorage.setItem('msb_language', language)
    document.documentElement.lang = language === 'or' ? 'or' : 'en'
    document.documentElement.classList.toggle('lang-or', language === 'or')
  }, [language])

  const setLanguage = useCallback((next: Language) => setLanguageState(next), [])
  const toggleLanguage = useCallback(
    () => setLanguageState((current) => (current === 'en' ? 'or' : 'en')),
    [],
  )

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t: (key, vars) => translate(language, key, vars),
      money: (amount) => formatCurrency(amount, language),
      date: (value) => formatDate(value, language),
      monthYear: (year, month) => formatMonthYear(year, month, language),
    }),
    [language, setLanguage, toggleLanguage],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider')
  return context
}
