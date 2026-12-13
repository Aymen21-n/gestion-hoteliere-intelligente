export const env: Readonly<{ VITE_API_URL: string }> = {
  VITE_API_URL: import.meta.env.VITE_API_URL || 'http://localhost:8080',
}
