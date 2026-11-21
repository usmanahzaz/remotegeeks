import localFont from 'next/font/local';

/** Brand fonts, shared by the website and the customer panel. */
export const geist = localFont({ src: '../public/fonts/geist.woff2', weight: '400 600', variable: '--font-geist', display: 'swap' });
export const newsreader = localFont({
  src: [
    { path: '../public/fonts/newsreader.woff2', weight: '400 500', style: 'normal' },
    { path: '../public/fonts/newsreader-italic.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--font-newsreader',
  display: 'swap',
});
export const jetbrains = localFont({ src: '../public/fonts/jetbrains-mono.woff2', weight: '400 500', variable: '--font-jetbrains', display: 'swap' });

export const fontVars = `${geist.variable} ${newsreader.variable} ${jetbrains.variable}`;
