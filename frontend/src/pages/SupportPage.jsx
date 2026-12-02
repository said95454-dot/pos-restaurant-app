import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LegalLayout, Section, CONTACT_EMAIL } from '@/components/LegalLayout';

const CONTENT = {
  es: {
    eyebrow: 'Ayuda',
    title: 'Soporte',
    intro: `¿Necesitas ayuda? Escríbenos a ${CONTACT_EMAIL} y te respondemos en menos de 24 horas hábiles. Incluye el nombre de tu restaurante y, si puedes, una captura de pantalla.`,
    faqTitle: 'Preguntas frecuentes',
    faq: [
      ['¿Cómo empiezo?', 'Crea tu cuenta con tu correo, agrega tus productos en "Productos", tus mesas en "Mesas" y tus cajeros en "Cajeros". Después ya puedes vender.'],
      ['¿Puedo usar varios iPads o iPhones a la vez?', 'Sí, hasta 3 dispositivos por cuenta. Entra con la misma cuenta en cada iPad o iPhone y elige su uso (Caja, Cocina o Pantalla del cliente): se sincronizan en tiempo real. Los administras en Configuración → Mis dispositivos.'],
      ['¿Funciona sin internet?', 'Sí, puedes seguir vendiendo. Las ventas se guardan en el dispositivo y se envían solas cuando vuelve la conexión.'],
      ['¿Cómo configuro los impuestos y la moneda?', 'Ve a Configuración → País e impuestos. Elige tu país (o agrega el tuyo), la moneda y el porcentaje de impuesto.'],
      ['Olvidé mi contraseña', 'En la pantalla de inicio toca "¿Olvidaste tu contraseña?" y te enviaremos un enlace a tu correo.'],
      ['Olvidé el PIN de un cajero', 'El dueño puede cambiarlo en "Cajeros" desde la cuenta del restaurante.'],
      ['La app va lenta en un iPad antiguo', 'Activa Configuración → Modo de efectos ligeros en ese iPad.'],
      ['¿Cómo borro mi cuenta?', 'En Configuración → Cuenta toca "Borrar mi cuenta", escribe tu contraseña y confirma. Se borra al instante junto con todos sus datos.'],
    ],
    privacy: 'Política de privacidad',
  },
  en: {
    eyebrow: 'Help',
    title: 'Support',
    intro: `Need help? Email us at ${CONTACT_EMAIL} and we will reply within 24 business hours. Include your restaurant name and, if possible, a screenshot.`,
    faqTitle: 'Frequently asked questions',
    faq: [
      ['How do I get started?', 'Create your account with your email, add your products in "Products", your tables in "Floor" and your cashiers in "Cashiers". Then you are ready to sell.'],
      ['Can I use several iPads or iPhones at once?', 'Yes, up to 3 devices per account. Sign in with the same account on each iPad or iPhone and choose its use (Register, Kitchen or Customer display): they sync in real time. Manage them in Settings → My devices.'],
      ['Does it work offline?', 'Yes, you can keep selling. Sales are stored on the device and sent automatically when the connection returns.'],
      ['How do I set taxes and currency?', 'Go to Settings → Country & taxes. Choose your country (or add yours), the currency and the tax rate.'],
      ['I forgot my password', 'On the sign-in screen tap "Forgot your password?" and we will email you a link.'],
      ['A cashier forgot their PIN', 'The owner can change it in "Cashiers" from the restaurant account.'],
      ['The app is slow on an older iPad', 'Turn on Settings → Lite effects mode on that iPad.'],
      ['How do I delete my account?', 'In Settings → Account tap "Delete my account", enter your password and confirm. It is deleted instantly with all its data.'],
    ],
    privacy: 'Privacy Policy',
  },
};

export default function SupportPage() {
  const { i18n } = useTranslation();
  const c = CONTENT[i18n.language?.startsWith('en') ? 'en' : 'es'];
  return (
    <LegalLayout eyebrow={c.eyebrow} title={c.title} testId="support-page">
      <p>{c.intro}</p>
      <Section title={c.faqTitle}>
        <div className="divide-y divide-white/5">
          {c.faq.map(([q, a], i) => (
            <details key={q} className="py-3 group" data-testid={`support-faq-${i}`}>
              <summary className="cursor-pointer font-semibold text-foreground list-none flex justify-between gap-4">
                {q}<span className="text-primary-500 group-open:rotate-45 transition-transform">+</span>
              </summary>
              <p className="mt-2 text-foreground/70">{a}</p>
            </details>
          ))}
        </div>
      </Section>
      <Link to="/privacy" className="inline-block text-sm font-semibold text-primary-500 hover:underline" data-testid="support-privacy-link">{c.privacy}</Link>
    </LegalLayout>
  );
}
