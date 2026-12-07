// Applies the saved theme before first paint to avoid a flash. A file rather than an
// inline script, so the Content Security Policy does not need 'unsafe-inline' for scripts.
try {
  var t = localStorage.getItem('sba-theme') || 'system'
  if (t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark')
  }
} catch {
  // Storage can be unavailable (private modes); the default theme applies.
}
