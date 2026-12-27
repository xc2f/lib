import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import * as React from 'react'

import { BilingualProvider } from '@/components/bilingual/BilingualProvider'
import { BackToTop } from '@/components/layout/BackToTop'
import { KeyboardShortcutsModal } from '@/components/layout/KeyboardShortcutsModal'
import { NavigationProgress } from '@/components/layout/NavigationProgress'
import { ServiceWorkerRegister } from '@/components/layout/ServiceWorkerRegister'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import { ReaderPreferencesProvider } from '@/components/reader/ReaderPreferencesProvider'

import './globals.css'

const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  variable: '--font-inter',
  display: 'swap',
  weight: '100 900',
  preload: true,
})

const newsreader = localFont({
  src: '../../node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2',
  variable: '--font-newsreader',
  display: 'swap',
  weight: '200 800',
  preload: true,
  adjustFontFallback: false,
  declarations: [
    { prop: 'size-adjust', value: '108%' },
    { prop: 'ascent-override', value: '84%' },
    { prop: 'descent-override', value: '22%' },
    { prop: 'line-gap-override', value: '0%' },
  ],
})

const jetbrainsMono = localFont({
  src: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  variable: '--font-jetbrains-mono',
  display: 'swap',
  weight: '100 800',
  preload: false,
  adjustFontFallback: false,
})

const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f7f4' },
    { media: '(prefers-color-scheme: dark)', color: '#131316' },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Lib 文库',
    template: '%s · Lib 文库',
  },
  description: '计算机、人工智能、图形学、数学与物理的双语技术文库。',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Lib 文库',
    statusBarStyle: 'default',
  },
  alternates: {
    types: {
      'application/rss+xml': [
        { url: '/rss.xml', title: 'Lib 文库 · 全站订阅' },
      ],
    },
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/favicon.svg?v=2', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('lib-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = saved === 'dark' || ((!saved || saved === 'system') && prefersDark);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    if (saved === 'dark' || saved === 'light') {
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var m = 0; m < metas.length; m++) {
        metas[m].setAttribute('content', saved === 'dark' ? '#131316' : '#f8f7f4');
      }
    }
    if (localStorage.getItem('lib-series-sidebar-collapsed') === '1') {
      document.documentElement.classList.add('series-sidebar-collapsed');
    }
    var ua = navigator.userAgent || '';
    var isMacDesktop =
      /Macintosh|Mac OS X/i.test(ua) &&
      !/iPhone|iPad|iPod/i.test(ua) &&
      !(navigator.maxTouchPoints && navigator.maxTouchPoints > 1);
    if (isMacDesktop) {
      document.documentElement.classList.add('os-mac');
    }
    var prefsRaw = localStorage.getItem('lib-reader-prefs');
    if (prefsRaw) {
      var prefs = JSON.parse(prefsRaw);
      if (prefs && (prefs.fontSize === 'sm' || prefs.fontSize === 'lg')) {
        document.documentElement.setAttribute('data-reader-font', prefs.fontSize);
      }
      var biMode = localStorage.getItem('lib-bilingual-mode');
      var isBi = biMode === 'en-zh' || biMode === 'zh-en';
      if (prefs && prefs.bilingualLayout === 'split' && isBi) {
        document.documentElement.classList.add('reader-bilingual-split');
      }
      if (prefs && prefs.focusMode === true) {
        document.documentElement.classList.add('reader-focus-mode');
      }
    }
  } catch (e) {}
  try {
    var reloadOnBrokenCss = function() {
      if (navigator.onLine === false) return;
      var key = 'lib-css-reload-ts';
      var last = Number(sessionStorage.getItem(key) || '0');
      var now = Date.now();
      if (!last || now - last > 15000) {
        sessionStorage.setItem(key, String(now));
        window.location.reload();
      }
    };
    window.addEventListener('error', function(e) {
      var t = e && e.target;
      if (
        t &&
        t.tagName === 'LINK' &&
        t.rel === 'stylesheet' &&
        typeof t.href === 'string' &&
        t.href.indexOf('/_next/static/css/') !== -1
      ) {
        reloadOnBrokenCss();
      }
    }, true);
    window.addEventListener('load', function() {
      var links = document.querySelectorAll('link[rel="stylesheet"]');
      for (var i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href') || '';
        if (href.indexOf('/_next/static/css/') !== -1 && !links[i].sheet) {
          reloadOnBrokenCss();
          break;
        }
      }
    });
  } catch (e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <style
          dangerouslySetInnerHTML={{
            __html:
              'html{background-color:#f8f7f4}html.dark{background-color:#131316}',
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>
          <BilingualProvider>
            <ReaderPreferencesProvider>
              <NavigationProgress />
              <ServiceWorkerRegister />
              <SiteHeader />
              <main className="flex-1">{children}</main>
              <SiteFooter />
              <BackToTop />
              <KeyboardShortcutsModal />
            </ReaderPreferencesProvider>
          </BilingualProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
