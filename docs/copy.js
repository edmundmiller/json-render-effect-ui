for (const button of document.querySelectorAll('[data-copy]')) {
  const label = button.textContent
  button.setAttribute('aria-live', 'polite')
  button.onclick = async () => {
    const block = document.getElementById(button.dataset.copy)
    try {
      await navigator.clipboard.writeText(block.textContent)
      button.textContent = 'Copied'
    } catch {
      window.getSelection().selectAllChildren(block)
      button.textContent = 'Selected · copy manually'
    }
    setTimeout(() => { button.textContent = label }, 2500)
  }
}
