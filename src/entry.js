// Match Orcas Island TT, including iPads requesting desktop pages. A
// touchscreen by itself is fine on a Windows laptop with a keyboard.
const shell = document.getElementById('gameShell')
const notice = document.getElementById('laptopNotice')
const mobile = Boolean(navigator.userAgentData?.mobile ||
  /Android|iPhone|iPad|iPod|Mobile|IEMobile|Windows Phone|Silk\/|Kindle|Tablet|webOS/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Macintosh|MacIntel/.test(navigator.userAgent+' '+navigator.platform)))
const fits = matchMedia('(min-width: 1024px) and (min-height: 576px) and (min-aspect-ratio: 3/2)')
let blocked, started = false
const full = document.getElementById('expandGame')
if (!mobile) {
  document.getElementById('laptopTitle').textContent = 'Expand the window'
  document.getElementById('deviceHint').hidden = true
  document.getElementById('windowHint').hidden = false
  full.onclick = async () => {
    try { await document.documentElement.requestFullscreen() }
    catch { full.hidden = true }
  }
}

async function start() {
  started = true
  // Keep the large title art, three.js, city tiles and audio off mobile.
  for (const image of shell.querySelectorAll('[data-cover]')) image.src = 'bay/title.png'
  try {
    await import('./intro.js')
    await import('./main.ts')
  } catch (error) {
    console.error(error)
    const message = document.getElementById('error')
    message.textContent = 'Game files could not load. Reload the page to try again.'
    message.hidden = false
  }
}
function check() {
  const stop = mobile || !fits.matches
  full.hidden = mobile || !document.fullscreenEnabled || !!document.fullscreenElement ||
    screen.width < 1024 || screen.height < 576 || screen.width < 1.5 * screen.height
  if (stop === blocked) return
  blocked = stop
  shell.inert = shell.hidden = blocked
  notice.hidden = !blocked
  if (blocked) notice.focus({preventScroll:true})
  window.dispatchEvent(new Event('playabilitychange'))
  if (!blocked && !started) start()
}
// Inert removes the controls from the tab order. Stop the global riding
// shortcuts too, leaving browser shortcuts and the notice itself available.
for (const type of ['keydown','keyup','keypress','pointerdown','pointerup','click','touchend']) {
  window.addEventListener(type, event => {
    if (blocked && event.target !== full) event.stopImmediatePropagation()
  }, true)
}
for (const type of ['resize','pageshow']) window.addEventListener(type, check)
document.addEventListener('fullscreenchange', check)
fits.addEventListener('change', check)
check()
