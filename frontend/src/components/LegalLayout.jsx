import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Mail } from 'lucide-react';
import Aurora from '@/components/Aurora';

export const CONTACT_EMAIL = 'said95454@gmail.com';
export const APP_NAME = 'POS Restaurante';

// Shared shell for public pages (privacy, support) — no login required
export const LegalLayout = ({ eyebrow, title, updated, children, testId }) => {
  const { i18n } = useTranslation();
  const es = !i18n.language?.startsWith('en');
  return (
    <div className="h-screen relative overflow-y-auto" data-testid={testId}>
      <div className="fixed inset-0 pointer-events-none"><Aurora /></div>
      <div className="relative z-10 max-w-3xl mx-auto px-5 sm:px-8 py-10 sm:py-16">
        <div className="flex items-center justify-between mb-8">
          <Link to="/login" className="inline-flex items-center gap-2 text-sm font-semibold text-foreground/60 hover:text-foreground" data-testid="legal-back-link">
            <ArrowLeft className="h-4 w-4" /> {APP_NAME}
          </Link>
          <div className="flex gap-1 text-xs font-bold">
            <button type="button" onClick={() => i18n.changeLanguage('es')} className={`px-2.5 py-1 rounded-lg ${es ? 'bg-primary-500 text-ink-950' : 'text-foreground/60'}`} data-testid="legal-lang-es">ES</button>
            <button type="button" onClick={() => i18n.changeLanguage('en')} className={`px-2.5 py-1 rounded-lg ${!es ? 'bg-primary-500 text-ink-950' : 'text-foreground/60'}`} data-testid="legal-lang-en">EN</button>
          </div>
        </div>
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary-500 mb-2">{eyebrow}</p>
        <h1 className="font-heading text-4xl sm:text-5xl font-black text-gradient mb-2">{title}</h1>
        {updated && <p className="text-xs text-foreground/40 mb-8">{updated}</p>}
        <div className="glass rounded-3xl p-6 sm:p-8 space-y-6 text-sm sm:text-base text-foreground/80 leading-relaxed">
          {children}
        </div>
        <a href={`mailto:${CONTACT_EMAIL}`} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary-500 hover:underline" data-testid="legal-contact-email">
          <Mail className="h-4 w-4" /> {CONTACT_EMAIL}
        </a>
      </div>
    </div>
  );
};

export const Section = ({ title, children }) => (
  <section>
    <h2 className="font-heading text-lg font-bold text-foreground mb-2">{title}</h2>
    <div className="space-y-2">{children}</div>
  </section>
);

export default LegalLayout;
