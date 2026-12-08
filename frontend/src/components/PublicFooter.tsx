import { Link } from 'react-router-dom'
import { Heart, Mail, MapPin, ShieldCheck, Smartphone } from 'lucide-react'
import { Logo } from './Logo'
import { useLanguage } from '../contexts/LanguageContext'

export function PublicFooter() {
  const { t } = useLanguage()
  return (
    <footer className="relative overflow-hidden bg-maroon-950 text-cream-100">
      <div className="absolute inset-0 opacity-[0.06] [background-image:radial-gradient(circle_at_20%_20%,#f5d98b_0,transparent_32%),radial-gradient(circle_at_80%_10%,#e4a62c_0,transparent_25%),radial-gradient(circle_at_50%_90%,#f5d98b_0,transparent_35%)]" />
      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo light />
            <p className="mt-5 max-w-md text-sm leading-relaxed text-cream-200/70">
              {t('footer.tagline')}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-saffron-400/30 bg-saffron-400/10 px-3 py-1.5 text-[11px] font-semibold text-saffron-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t('footer.transparency')}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-300">
              {t('footer.links')}
            </h3>
            <div className="mt-4 flex flex-col gap-2.5 text-sm text-cream-200/75">
              <a href="/#transparency" className="transition hover:text-white">
                {t('nav.transparency')}
              </a>
              <a href="/#how-it-works" className="transition hover:text-white">
                {t('nav.how.title')}
              </a>
              <a href="/#events" className="transition hover:text-white">
                {t('nav.events')}
              </a>
              <a href="/#about" className="transition hover:text-white">
                {t('nav.about')}
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-300">
              {t('footer.memberArea')}
            </h3>
            <div className="mt-4 flex flex-col gap-2.5 text-sm text-cream-200/75">
              <Link to="/login" className="transition hover:text-white">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="transition hover:text-white">
                {t('nav.join')}
              </Link>
              <div className="mt-3 flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-saffron-300" />
                <span>{t('footer.contactLine')}</span>
              </div>
              <div className="flex items-start gap-2">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-saffron-300" />
                <span>{t('footer.upi')}</span>
              </div>
              <div className="flex items-start gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-saffron-300" />
                <span>admin@maasinghabahini.org</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-cream-100/10 pt-6 text-xs text-cream-200/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {t('brand.name')}. {t('footer.rights')}
          </p>
          <p className="inline-flex items-center gap-1.5">
            Made with <Heart className="h-3.5 w-3.5 text-saffron-400" /> for Dulhapali
          </p>
        </div>
      </div>
    </footer>
  )
}
