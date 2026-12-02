// @ts-check
import { defineConfig } from 'astro/config';

// MarineElect: static Astro build on Cloudflare Pages, served at marineelect.sujikumar.com.
export default defineConfig({
  site: 'https://marineelect.sujikumar.com',
  output: 'static',
  outDir: './dist',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  trailingSlash: 'ignore',
});
