import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { color, cssVariables } from './design-system/tokens.mjs'

/**
 * Writes the design system's custom properties (dark theme) into the page's
 * <head> at build time, so the first paint already has them.
 */
function designTokens() {
  const css = (block) =>
    Object.entries(block)
      .map(([key, value]) => (typeof value === 'object' ? `${key}{${css(value)}}` : `${key}:${value};`))
      .join('')
  return {
    name: 'design-tokens',
    transformIndexHtml: () => [
      { tag: 'style', children: css(cssVariables('dark')), injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'theme-color', content: color.background }, injectTo: 'head' },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), designTokens()],
  base: '/yield_curve_heatmap_app/',
})
