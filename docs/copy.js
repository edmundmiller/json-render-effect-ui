const sections = [...document.querySelectorAll('article section')]
const links = document.querySelectorAll('aside a[href^="#"], #mobile-nav a[href^="#"]')
const menu = document.querySelector('#mobile-nav')
menu.addEventListener('click', event => {
  if (event.target.closest('a')) menu.open = false
})

function highlightSection() {
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
  const current = atEnd ? sections.at(-1) : sections.findLast(section => section.getBoundingClientRect().top <= 140)
  for (const link of links) {
    if (link.hash === `#${current?.id ?? 'intro'}`) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

highlightSection()
window.addEventListener('scroll', highlightSection)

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
