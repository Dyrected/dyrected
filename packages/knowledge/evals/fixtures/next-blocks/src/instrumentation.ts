export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const base = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '')
    console.log(`\n  ➜  Dyrected admin:  ${base}/admin`)
    console.log(`  ➜  Dyrected API:    ${base}/dyrected`)
    console.log('')
  }
}
