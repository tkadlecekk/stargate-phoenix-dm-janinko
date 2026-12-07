// Session art carousel: a main picture, arrows, and a scrollable strip of thumbnails.
// Without JavaScript the first picture and the thumbnail links (to the full images) still work.
for (const root of document.querySelectorAll("[data-carousel]")) {
  const thumbs = [...root.querySelectorAll("[data-thumbs] a")]
  const strip = root.querySelector("[data-thumbs]")
  const img = root.querySelector("[data-main-img]")
  const link = root.querySelector("[data-main-link]")
  const caption = root.querySelector("[data-caption]")
  const pos = root.querySelector("[data-pos]")
  const prev = root.querySelector("[data-prev]")
  const next = root.querySelector("[data-next]")
  let current = 0

  // no wrap-around: the arrows stop at the first and the last picture
  const arrows = () => {
    prev.disabled = current === 0
    next.disabled = current === thumbs.length - 1
  }

  // warm the browser cache so switching is instant
  const preload = (i) => {
    const t = thumbs[i]
    if (t && !t.dataset.loaded) {
      new Image().src = t.dataset.full
      t.dataset.loaded = "1"
    }
  }

  function show(i) {
    if (i < 0 || i >= thumbs.length || i === current) return
    current = i
    const t = thumbs[current]
    img.src = t.dataset.full
    img.alt = t.dataset.caption
    link.href = t.dataset.full
    caption.textContent = t.dataset.caption
    pos.textContent = current + 1
    thumbs.forEach((x, k) => (k === current ? x.setAttribute("aria-current", "true") : x.removeAttribute("aria-current")))
    // keep the active thumbnail visible inside the strip, without scrolling the page
    // (measured against the strip itself: offsetLeft would be relative to the page)
    const li = t.parentElement
    const left = strip.scrollLeft + (li.getBoundingClientRect().left - strip.getBoundingClientRect().left) - (strip.clientWidth - li.offsetWidth) / 2
    strip.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
    arrows()
    preload(current + 1)
    preload(current - 1)
  }

  thumbs.forEach((t, i) =>
    t.addEventListener("click", (e) => {
      e.preventDefault()
      show(i)
    }),
  )
  prev.addEventListener("click", () => show(current - 1))
  next.addEventListener("click", () => show(current + 1))

  // keyboard ← → anywhere on the page (except while typing)
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return
    if (e.key === "ArrowLeft") show(current - 1)
    else if (e.key === "ArrowRight") show(current + 1)
    else return
    e.preventDefault()
  })

  // swipe on touch screens
  let x0 = null
  link.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true })
  link.addEventListener("touchend", (e) => {
    if (x0 === null) return
    const dx = e.changedTouches[0].clientX - x0
    x0 = null
    if (Math.abs(dx) > 40) show(current + (dx < 0 ? 1 : -1))
  })

  arrows()
  preload(1)
}
