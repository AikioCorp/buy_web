import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    env: { VITE_API_BASE_URL: 'http://127.0.0.1:3999' },
    coverage: {
      include: [
        'src/lib/whatsappRequest.ts',
        'src/lib/idempotency.ts',
        'src/components/WhatsAppPhonePopup.tsx',
        'src/components/WhatsAppRequestResult.tsx',
        'src/stores/cartStore.ts',
      ],
    },
  },
})
