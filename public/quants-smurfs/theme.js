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
