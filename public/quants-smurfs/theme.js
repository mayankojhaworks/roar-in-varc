try {
  if (localStorage.getItem('roar-theme') === 'dark') document.documentElement.dataset.theme = 'dark'
} catch {
  // The parent workspace can still apply its current theme after load.
}

window.addEventListener('storage', (event) => {
  if (event.key !== 'roar-theme' && event.key !== null) return
  if (event.newValue === 'dark') document.documentElement.dataset.theme = 'dark'
  else delete document.documentElement.dataset.theme
})

// Load the isolated display-only math renderer without touching embedded question data.
if (document.currentScript?.src) {
  const mathRenderer = document.createElement('script')
  mathRenderer.src = new URL('./math-renderer.js', document.currentScript.src).href
  mathRenderer.async = false
  document.head.append(mathRenderer)
}

// Completed-session export uses the same bank and math renderer in a read-only preview.
if (document.currentScript?.src) {
  const pdfExport = document.createElement('script')
  pdfExport.src = new URL('./test-pdf.js', document.currentScript.src).href
  pdfExport.async = false
  document.head.append(pdfExport)
}
