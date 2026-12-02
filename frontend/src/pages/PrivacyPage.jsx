import React from 'react';
import { useTranslation } from 'react-i18next';
import { LegalLayout, Section, CONTACT_EMAIL, APP_NAME } from '@/components/LegalLayout';

const CONTENT = {
  es: {
    eyebrow: 'Legal',
    title: 'Política de privacidad',
    updated: 'Última actualización: diciembre 2026',
    sections: [
      ['Quiénes somos', `${APP_NAME} es un sistema de punto de venta para restaurantes. Esta política explica qué datos guardamos cuando un restaurante usa la app y cómo los protegemos.`],
      ['Datos que guardamos', [
        'Cuenta del restaurante: correo electrónico, nombre del negocio y contraseña (guardada cifrada, nunca en texto).',
        'Configuración del negocio: logo, país, moneda, impuestos y propinas.',
        'Operación: productos, mesas, pedidos, ventas, cortes de caja y comandas de cocina.',
        'Cajeros y meseros: nombre y PIN (el PIN se guarda cifrado).',
        'Clientes: solo el nombre que el cajero escriba en un pedido, si lo escribe. No pedimos datos de tarjetas.',
      ]],
      ['Para qué los usamos', 'Únicamente para que el sistema funcione: registrar ventas, sincronizar los iPads e iPhones del restaurante, generar tickets y reportes, y recuperar la contraseña por correo.'],
      ['Lo que NO hacemos', 'No vendemos ni compartimos tus datos con anunciantes. No mostramos publicidad. No rastreamos a los usuarios en otras apps o sitios web.'],
      ['Pagos con tarjeta', 'La app no procesa ni guarda números de tarjeta. Si el restaurante usa una terminal de cobro externa, esa empresa maneja los datos del pago con su propia política.'],
      ['Separación entre restaurantes', 'Cada restaurante solo puede ver su propia información. Ningún otro restaurante tiene acceso a tus ventas, productos o cajeros.'],
      ['Dónde se guardan', 'Los datos se guardan en servidores seguros en la nube con conexión cifrada (HTTPS). Cada dispositivo guarda una copia temporal para seguir vendiendo sin internet y la sincroniza al reconectarse.'],
      ['Cuánto tiempo', 'Guardamos los datos mientras la cuenta esté activa. Puedes borrar tu cuenta y toda su información en cualquier momento desde Configuración → Cuenta → "Borrar mi cuenta", o escribiéndonos.'],
      ['Tus derechos', 'Puedes pedir una copia de tus datos, corregirlos o borrarlos. Desde la app puedes exportar tus ventas en CSV en cualquier momento.'],
      ['Menores de edad', 'La app está dirigida a negocios y no está pensada para menores de 13 años.'],
      ['Cambios', 'Si cambiamos esta política, actualizaremos la fecha de arriba y avisaremos dentro de la app cuando el cambio sea importante.'],
      ['Contacto', `Para cualquier duda sobre privacidad escríbenos a ${CONTACT_EMAIL}.`],
    ],
  },
  en: {
    eyebrow: 'Legal',
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    sections: [
      ['Who we are', `${APP_NAME} is a point-of-sale system for restaurants. This policy explains what data we store when a restaurant uses the app and how we protect it.`],
      ['Data we store', [
        'Restaurant account: email, business name and password (stored hashed, never in plain text).',
        'Business settings: logo, country, currency, taxes and tips.',
        'Operations: products, tables, orders, sales, cash closes and kitchen tickets.',
        'Cashiers and waiters: name and PIN (the PIN is stored hashed).',
        'Customers: only the name a cashier types on an order, if any. We never ask for card data.',
      ]],
      ['How we use it', 'Only to run the service: record sales, sync the restaurant\'s iPads and iPhones, print receipts and reports, and send password-reset emails.'],
      ['What we do NOT do', 'We do not sell or share your data with advertisers. We show no ads. We do not track users across other apps or websites.'],
      ['Card payments', 'The app does not process or store card numbers. If the restaurant uses an external card terminal, that provider handles payment data under its own policy.'],
      ['Separation between restaurants', 'Each restaurant can only see its own information. No other restaurant can access your sales, products or cashiers.'],
      ['Where it is stored', 'Data is stored on secure cloud servers over encrypted connections (HTTPS). Each device keeps a temporary copy so you can keep selling offline; it syncs when the connection returns.'],
      ['Retention', 'We keep data while the account is active. You can delete your account and all its data at any time from Settings → Account → "Delete my account", or by emailing us.'],
      ['Your rights', 'You may request a copy of your data, correct it or delete it. You can export your sales as CSV from the app at any time.'],
      ['Children', 'The app is intended for businesses and is not directed to children under 13.'],
      ['Changes', 'If we change this policy we will update the date above and notify you in the app when the change is significant.'],
      ['Contact', `For any privacy question email us at ${CONTACT_EMAIL}.`],
    ],
  },
};

export default function PrivacyPage() {
  const { i18n } = useTranslation();
  const c = CONTENT[i18n.language?.startsWith('en') ? 'en' : 'es'];
  return (
    <LegalLayout eyebrow={c.eyebrow} title={c.title} updated={c.updated} testId="privacy-page">
      {c.sections.map(([title, body]) => (
        <Section key={title} title={title}>
          {Array.isArray(body)
            ? <ul className="list-disc pl-5 space-y-1">{body.map(b => <li key={b}>{b}</li>)}</ul>
            : <p>{body}</p>}
        </Section>
      ))}
    </LegalLayout>
  );
}
