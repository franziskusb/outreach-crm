import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { cookies, headers } from 'next/headers';
import { DialerProvider } from '@/components/dialer/dialer-provider';
import { I18nProvider } from '@/components/i18n/i18n-provider';
import { LANG_COOKIE, pickLanguage, translate } from '@/lib/i18n';
import { getDb } from '@/server/db/client';
import { getSettings } from '@/server/settings';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

async function initialLanguage() {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return pickLanguage({
    cookie: c.get(LANG_COOKIE)?.value,
    setting: getSettings(getDb()).language,
    acceptLanguage: h.get('accept-language'),
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await initialLanguage(), 'app.title') };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b1b33' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await initialLanguage();
  return (
    <html lang={lang} className={inter.variable}>
      <body className="flex h-dvh flex-col">
        <I18nProvider initial={lang}>
          <DialerProvider>{children}</DialerProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
