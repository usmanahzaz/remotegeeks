import localFont from 'next/font/local';

/**
 * Brand fonts, shared by the website and the customer panel. Headings: Cabinet Grotesk. Body: Satoshi.
 * Both are variable fonts from Fontshare (Indian Type Foundry Free Font License: free for commercial use).
 */
export const satoshi = localFont({ src: '../public/fonts/satoshi-variable.woff2', weight: '300 900', variable: '--font-satoshi', display: 'swap' });
export const cabinet = localFont({ src: '../public/fonts/cabinet-grotesk-variable.woff2', weight: '100 900', variable: '--font-cabinet', display: 'swap' });
export const jetbrains = localFont({ src: '../public/fonts/jetbrains-mono.woff2', weight: '400 500', variable: '--font-jetbrains', display: 'swap' });

export const fontVars = `${satoshi.variable} ${cabinet.variable} ${jetbrains.variable}`;
