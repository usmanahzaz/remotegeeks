import localFont from 'next/font/local';

/** Brand fonts, shared by the website and the customer panel. Headings and body both use Geist. */
export const geist = localFont({ src: '../public/fonts/geist.woff2', weight: '400 600', variable: '--font-geist', display: 'swap' });
export const jetbrains = localFont({ src: '../public/fonts/jetbrains-mono.woff2', weight: '400 500', variable: '--font-jetbrains', display: 'swap' });

export const fontVars = `${geist.variable} ${jetbrains.variable}`;
