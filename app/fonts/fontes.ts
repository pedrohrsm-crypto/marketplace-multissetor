// Fontes do guia visual (docs/GUIA-VISUAL.md), servidas localmente a partir dos pacotes @fontsource:
// nenhuma requisição a CDN no build nem em tempo de execução. Cada uma vira uma variável CSS usada
// pelos tokens --fonte-* de globals.css.
import localFont from 'next/font/local';

export const fonteTitulo = localFont({
  src: [
    { path: '../../node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2', weight: '700', style: 'normal' },
    { path: '../../node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--fonte-bricolage',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const fonteCorpo = localFont({
  src: [
    { path: '../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--fonte-jakarta',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const fonteMono = localFont({
  src: [{ path: '../../node_modules/@fontsource/dm-mono/files/dm-mono-latin-500-normal.woff2', weight: '500', style: 'normal' }],
  variable: '--fonte-dm-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'monospace'],
});
