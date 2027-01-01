import { loadQuartzConfig, loadQuartzLayout } from "./quartz/plugins/loader/config-loader"
import { visit } from "unist-util-visit"
import {
  BackLink,
  Meta,
  NotesTitle,
  RetroList,
  SideNav,
  SiteFooter,
  SiteName,
} from "./quartz/components/site"

const config = await loadQuartzConfig()

// Footnotes as on Substack: a plain superscript number in the text, and the same
// number in front of the note, linking back to where it was cited.
// Search opens on click (the plugin does that). This adds the closing animation:
// click elsewhere, click the magnifier again, or press Escape.
const searchClose = `
(() => {
  if (window.siteSearch) return
  window.siteSearch = true
  const box = () => document.querySelector(".search .search-container")
  const isOpen = () => box()?.classList.contains("active")
  const inside = (el) => el?.closest?.(".search .search-bar, .search .search-layout, .search .search-preview")

  const close = () => {
    const container = box()
    if (!isOpen() || container.classList.contains("closing")) return
    container.classList.add("closing")
    setTimeout(() => {
      container.classList.remove("closing")
      container.click() // the search plugin closes on a click on its backdrop
      document.activeElement?.blur()
    }, 250)
  }

  // phones: the panel fits the part of the screen the keyboard leaves free
  const view = window.visualViewport
  const fit = () => {
    document.documentElement.style.setProperty("--view-height", view.height + "px")
    document.documentElement.style.setProperty("--view-top", view.offsetTop + "px")
  }
  if (view) {
    view.addEventListener("resize", fit)
    view.addEventListener("scroll", fit)
    fit()
  }
  // the search plugin forces its preview off on phones; only an inline style outranks that
  const showPreview = () => {
    const preview = document.querySelector(".search .search-preview")
    if (!preview) return
    const show =
      matchMedia("(max-width: 800px)").matches &&
      preview.parentElement.classList.contains("display-results")
    if (show) preview.style.setProperty("display", "block", "important")
    else preview.style.removeProperty("display")
  }
  new MutationObserver(showPreview).observe(document.documentElement, {
    subtree: true,
    attributeFilter: ["class"],
  })
  addEventListener("resize", showPreview)
  // scrolling the results puts the keyboard away, and the preview follows the top result
  const results = (el) => el?.closest?.(".search .results-container")
  document.addEventListener(
    "touchmove",
    (e) => {
      if (results(e.target)) document.activeElement?.blur()
    },
    { passive: true },
  )
  document.addEventListener(
    "scroll",
    (e) => {
      const list = results(e.target)
      if (!list || !matchMedia("(max-width: 800px)").matches) return
      const cards = [...list.querySelectorAll(".result-card:not(.no-match)")]
      const edge = list.getBoundingClientRect().top
      const atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 2
      const card = atEnd
        ? cards.at(-1)
        : cards.find((c) => c.getBoundingClientRect().top + c.offsetHeight / 2 > edge)
      if (card && !card.classList.contains("focus"))
        card.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
    },
    true,
  )

  document.addEventListener("pointerdown", (e) => {
    if (!isOpen()) return
    // the magnifier sits at the right end of the open bar
    const bar = e.target.closest?.(".search .search-bar")
    const onIcon = bar && e.clientX > bar.getBoundingClientRect().right - 44
    if (onIcon) e.preventDefault()
    if (onIcon || !inside(e.target)) close()
  })
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !isOpen()) return
      e.preventDefault()
      e.stopImmediatePropagation()
      close()
    },
    true,
  )
})()
`
// The dinner note draws its menu cards with its own script, which doesn't run
// when you click through from another page. Start it (or redraw) after each move.
const dinnerMenus = `
document.addEventListener("nav", () => {
  const grid = document.getElementById("menuContainer")
  if (!grid || grid.children.length) return
  if (typeof menuSystem !== "undefined") return menuSystem.renderMenuGrid()
  const tag = document.querySelector('article script[src$="menus.js"]')
  if (!tag) return
  const script = document.createElement("script")
  script.src = tag.src
  document.body.append(script)
})
`
config.plugins.transformers.push({
  name: "DinnerMenus",
  externalResources: () => ({
    js: [{ script: dinnerMenus, loadTime: "afterDOMReady", contentType: "inline" }],
  }),
})

// Links in the text preview on hover; the backlinks list on the right doesn't.
// footnote numbers get their own small preview: just the notes, not the page
const footnotePreview = `
(() => {
  if (window.footnotePreview) return
  window.footnotePreview = true
  let box, timer
  const remove = () => { box?.remove(); box = null }
  const later = () => (timer = setTimeout(remove, 200))
  const keep = () => clearTimeout(timer)

  const show = (ref) => {
    keep()
    remove()
    const id = decodeURIComponent(ref.getAttribute("href").split("#")[1])
    const note = document.getElementById(id)
    const list = note?.closest("ol")
    if (!list) return
    box = document.createElement("aside")
    box.className = "footnote-preview"
    const notes = list.cloneNode(true)
    const at = [...list.children].indexOf(note)
    notes.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"))
    notes.querySelectorAll("a[data-footnote-backref]").forEach((a) => {
      a.removeAttribute("href")
      a.removeAttribute("class")
    })
    box.append(notes)
    document.body.append(box)
    box.addEventListener("pointerenter", keep)
    box.addEventListener("pointerleave", later)
    const link = ref.getBoundingClientRect()
    const size = box.getBoundingClientRect()
    const left = Math.min(Math.max(8, link.left - size.width / 2), innerWidth - size.width - 8)
    const below = link.bottom + 8
    const top = below + size.height > innerHeight ? link.top - size.height - 8 : below
    box.style.left = left + "px"
    box.style.top = top + "px"
    // a long section scrolls so that the note in question is in view
    const target = notes.children[at]
    target.classList.add("target")
    box.scrollTop = target.offsetTop - Math.max(0, (box.clientHeight - target.offsetHeight) / 2)
  }

  document.addEventListener("nav", () => {
    remove()
    for (const ref of document.querySelectorAll("a[data-footnote-ref]")) {
      ref.dataset.noPopover = "true"
      if (!matchMedia("(hover: hover)").matches) continue
      const enter = () => show(ref)
      ref.addEventListener("pointerenter", enter)
      ref.addEventListener("pointerleave", later)
      ref.addEventListener("click", remove)
      window.addCleanup?.(() => {
        ref.removeEventListener("pointerenter", enter)
        ref.removeEventListener("pointerleave", later)
        ref.removeEventListener("click", remove)
      })
    }
  })
})()
`

const plainBacklinks = `
document.addEventListener("nav", () => {
  for (const link of document.querySelectorAll(".backlinks a")) link.dataset.noPopover = "true"
})
`
config.plugins.transformers.push({
  name: "PlainBacklinks",
  externalResources: () => ({
    js: [
      { script: plainBacklinks, loadTime: "afterDOMReady", contentType: "inline" },
      { script: footnotePreview, loadTime: "afterDOMReady", contentType: "inline" },
    ],
  }),
})

// "back" returns to the page you came from; on a first visit it goes up a level
// switching light and dark the way heatheryuan.com does (its theme.js)
const themeWash = `
(() => {
  if (window.themeWash) return
  window.themeWash = true
  const FADE = 700
  const fadeIn = (el, delay) =>
    el.animate([{ opacity: 0, offset: 0 }], { duration: FADE, delay, easing: "ease-out", fill: "backwards" }).finished
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  const all = (q) => [...document.querySelectorAll(q)].filter((el) => el.getClientRects().length)
  // presses can overlap: each animation finishes, with the newer one layered over it
  let latest = 0
  let running = 0
  let target // the theme the newest press asked for

  const change = async (button, theme) => {
    const turn = ++latest
    running++
    target = theme
    const root = document.documentElement
    const show = () => {
      root.setAttribute("saved-theme", theme)
      document.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }))
    }
    const wash = document.createElement("div")
    wash.className = "wash " + theme
    wash.setAttribute("aria-hidden", "true")
    wash.style.zIndex = 100 + 2 * turn
    document.body.append(wash)
    const box = button.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const size = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 4
    // raise an element just above this press's blot, in the new colours
    const lift = (el) => {
      el.classList.remove("light", "dark")
      el.classList.add("arriving", theme)
      el.style.zIndex = 101 + 2 * turn
    }
    try {
      wash.animate(
        { maskSize: ["0px 0px", size + "px " + size + "px"],
          maskPosition: [x + "px " + y + "px", x - size / 2 + "px " + (y - size / 2) + "px"] },
        { duration: 1100, easing: "ease-in-out", fill: "forwards" })
      // the corner icons sit above the blot: recolour them as it leaves them
      await wait(150)
      all(".search, .darkmode").forEach(lift)
      // the name doesn't wait for the spread to finish
      await wait(550)
      const name = all(".page-header .page-title")
      // the name and sidebar arrive together, as on heatheryuan.com
      const nav = all(".sidebar.left .notes-title, .sidebar.left .sidenav li")
      name.forEach(lift)
      all(".page > #quartz-body .sidebar.left").forEach(lift)
      const early = [...name.map((el) => fadeIn(el, 0)), ...nav.map((el, i) => fadeIn(el, i * 70))]
      await wait(200)
      show()
      // then everything else in horizontal bands, top to bottom, across all three columns
      const parts = all(
          ".page-header .popover-hint > *, .center article > *, .retro-list > li, " +
          ".sidebar.right > *, footer",
      )
      const tops = parts.map((el) => Math.min(el.getBoundingClientRect().top, innerHeight))
      const bands = [] // where each band starts
      for (const top of [...tops].sort((a, b) => a - b))
        if (!bands.length || top - bands[bands.length - 1] > 60) bands.push(top)
      const content = parts.map((el, i) =>
        fadeIn(el, Math.min(bands.filter((start) => start <= tops[i]).length - 1, 8) * 150))
      wash.remove() // same colour as the page now, so this doesn't show
      await Promise.all([...early, ...content])
    } finally {
      wash.remove()
      // only the newest press tidies up; an older one must not undo it
      if (turn === latest) {
        show()
        document.querySelectorAll(".arriving").forEach((el) => {
          el.classList.remove("arriving", "light", "dark")
          el.style.removeProperty("z-index")
        })
      }
      if (--running === 0) latest = 0
    }
  }

  // coming back with the back button: the choice may have changed on the main site meanwhile
  window.addEventListener("pageshow", () => {
    const theme = localStorage.getItem("theme")
    const root = document.documentElement
    if (!theme || theme === root.getAttribute("saved-theme")) return
    root.setAttribute("saved-theme", theme)
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }))
  })

  window.addEventListener(
    "click",
    (e) => {
      const button = e.target.closest?.(".darkmode")
      if (!button || matchMedia("(prefers-reduced-motion: reduce)").matches) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const now = running ? target : document.documentElement.getAttribute("saved-theme")
      const theme = now === "dark" ? "light" : "dark"
      try { localStorage.setItem("theme", theme) } catch {}
      change(button, theme)
    },
    true,
  )
})()
`

// phones: the menu button opens the sidebar list
const sideNav = `
(() => {
  if (window.sideNav) return
  window.sideNav = true
  const set = (open) => {
    document.querySelectorAll(".sidenav").forEach((el) => {
      el.classList.toggle("open", open)
      el.querySelector(".nav-toggle")?.setAttribute("aria-expanded", String(open))
    })
    document.documentElement.classList.toggle("nav-open", open)
    const row = open && document.querySelector(".sidebar.left")
    if (row) {
      const bottom = row.getBoundingClientRect().bottom
      document.documentElement.style.setProperty("--menu-top", bottom + 4 + "px")
    }
  }
  document.addEventListener("click", (e) => {
    const open = document.documentElement.classList.contains("nav-open")
    if (e.target.closest?.(".nav-toggle")) set(!open)
    else if (open && e.target.closest?.(".sidenav a")) set(false)
  })
  document.addEventListener("keydown", (e) => e.key === "Escape" && set(false))
  document.addEventListener("nav", () => set(false))
})()
`

// a new page starts at the top, rather than gliding up from where you were.
// Jumps within a page (table of contents) stay smooth.
const startAtTop = `
(() => {
  if (window.startAtTop) return
  window.startAtTop = true
  const root = document.documentElement
  document.addEventListener("prenav", () => (root.style.scrollBehavior = "auto"))
  document.addEventListener("nav", () =>
    requestAnimationFrame(() => root.style.removeProperty("scroll-behavior")),
  )
})()
`

// phones: line the search icon up with the menu row
const cornerIcons = `
(() => {
  if (window.cornerIcons) return
  window.cornerIcons = true
  const place = () => {
    const root = document.documentElement
    const box = document.querySelector(".sidebar.left .nav-toggle")?.getBoundingClientRect()
    if (!box?.height) return root.style.removeProperty("--corner-top")
    root.style.setProperty("--corner-top", box.top + scrollY + (box.height - 36) / 2 + "px")
  }
  addEventListener("resize", place)
  document.addEventListener("nav", place)
  document.fonts?.ready.then(place)
  place()
})()
`

// Where the search preview opens. The plugin fills it, then scrolls to a match a
// frame later, which flashes. So set the position as soon as it is filled, and
// show the page from its title when the match is near the top anyway.
const previewFromTop = `
(() => {
  if (window.previewFromTop) return
  window.previewFromTop = true
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop")
  // value is the plugin's choice: 50px above the match
  const choose = (box, value) => (value + 50 < box.clientHeight * 0.75 ? 0 : value)
  const settle = (box) => {
    if (!Object.hasOwn(box, "scrollTop")) {
      Object.defineProperty(box, "scrollTop", {
        configurable: true,
        get: () => native.get.call(box),
        set: (value) => native.set.call(box, choose(box, value)),
      })
    }
    // the same match the plugin picks: the longest one
    const mark = [...box.getElementsByClassName("highlight")].sort(
      (a, b) => b.innerHTML.length - a.innerHTML.length,
    )[0]
    if (!mark) return
    let top = 0
    for (let el = mark; el && el !== box; el = el.offsetParent) top += el.offsetTop
    box.scrollTop = Math.max(0, top - 50)
  }
  new MutationObserver((changes) => {
    for (const change of changes) {
      const box = change.target.closest?.(".search-preview")?.querySelector(".preview-container")
      if (box) return settle(box)
    }
  }).observe(document.documentElement, { childList: true, subtree: true })
})()
`

// fetch the pages behind the search results ahead of time, so previews are ready
const prefetchResults = `
(() => {
  if (window.prefetchResults) return
  window.prefetchResults = true
  const seen = new Set()
  let timer
  new MutationObserver(() => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (!matchMedia("(min-width: 801px)").matches) return
      for (const card of [...document.querySelectorAll(".search a.result-card[href]")].slice(0, 8)) {
        const url = card.href.split("#")[0].split("?")[0]
        if (seen.has(url)) continue
        seen.add(url)
        fetch(url).catch(() => seen.delete(url))
      }
    }, 200)
  }).observe(document.documentElement, { childList: true, subtree: true })
})()
`

const goBack = `
(() => {
  if (window.siteTrail) return
  const trail = (window.siteTrail = [location.pathname])
  document.addEventListener("nav", () => {
    if (trail[trail.length - 2] === location.pathname) trail.pop()
    else if (trail[trail.length - 1] !== location.pathname) trail.push(location.pathname)
  })
  window.addEventListener(
    "click",
    (e) => {
      if (!e.target.closest?.(".back-link a")) return
      // "page not found" goes back to whatever came before, however you got here
      const lost = document.body.dataset.slug === "404" && history.length > 1
      if (trail.length < 2 && !lost) return
      if (e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      e.stopImmediatePropagation()
      history.back()
    },
    true,
  )
})()
`
config.plugins.transformers.push({
  name: "GoBack",
  externalResources: () => ({
    js: [{ script: goBack, loadTime: "afterDOMReady", contentType: "inline" }],
  }),
})

// Wide screens: clicking "Table of Contents" or "Backlinks" slides that panel off
// to the right, leaving a tab at the edge that brings it back.
const sidePanels = `
(() => {
  if (window.sidePanels) return
  window.sidePanels = true
  const wide = matchMedia("(min-width: 1200px)")
  const panels = [
    ["contents", ".sidebar.right .toc", "button.toc-header"],
    ["backlinks", ".sidebar.right .backlinks", "h3"],
  ]
  const away = (name) => localStorage.getItem("away-" + name) === "1"

  const set = (panel, name, hidden) => {
    localStorage.setItem("away-" + name, hidden ? "1" : "0")
    panel.classList.toggle("away", hidden)
  }

  const setup = () => {
    for (const [name, selector, heading] of panels) {
      const panel = document.querySelector(selector)
      const title = panel?.querySelector(":scope > " + heading)
      if (!title) continue
      title.classList.add("panel-title")
      title.setAttribute("title", "slide away")
      if (title.tagName !== "BUTTON") {
        title.setAttribute("role", "button")
        title.tabIndex = 0
      }
      let tab = panel.querySelector(":scope > .panel-tab")
      if (!tab) {
        tab = document.createElement("button")
        tab.type = "button"
        tab.className = "panel-tab"
        tab.textContent = name
        panel.append(tab)
      }
      panel.classList.toggle("away", away(name))
      tab.style.top = panel.getBoundingClientRect().top + "px"
    }
  }

  const act = (e) => {
    if (!wide.matches) return
    for (const [name, selector, heading] of panels) {
      const hit = e.target.closest?.(selector + " > .panel-title, " + selector + " > .panel-tab")
      if (!hit) continue
      e.preventDefault()
      e.stopImmediatePropagation()
      const panel = hit.parentElement
      set(panel, name, !hit.classList.contains("panel-tab"))
      panel.querySelector(":scope > .panel-tab").style.top =
        panel.getBoundingClientRect().top + "px"
    }
  }
  window.addEventListener("click", act, true)
  window.addEventListener(
    "keydown",
    (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("h3.panel-title")) act(e)
    },
    true,
  )
  document.addEventListener("nav", setup)
  addEventListener("resize", setup)
  setup()
})()
`
config.plugins.transformers.push({
  name: "SidePanels",
  externalResources: () => ({
    js: [{ script: sidePanels, loadTime: "afterDOMReady", contentType: "inline" }],
  }),
})

const searchPlaceholder = `
document.addEventListener("nav", () => {
  const input = document.querySelector(".search .search-bar")
  if (input) input.placeholder = "search for something..."
})
`
config.plugins.transformers.push({
  name: "SearchPlaceholder",
  externalResources: () => ({
    js: [{ script: searchPlaceholder, loadTime: "afterDOMReady", contentType: "inline" }],
  }),
})

// Link previews grow out of the link they belong to, and shrink back into it.
const previewOrigin = `
(() => {
  if (window.previewOrigin) return
  window.previewOrigin = true
  let link
  document.addEventListener("pointerover", (e) => {
    link = e.target.closest?.("a.internal") ?? link
  })
  const aim = (popover) => {
    if (!link || popover.matches(":hover")) return
    const from = link.getClientRects()[0]
    const to = popover.getBoundingClientRect()
    const inner = popover.firstElementChild
    if (!from || !inner) return
    const x = from.left + from.width / 2 - to.left - inner.offsetLeft
    const y = from.top + from.height / 2 - to.top - inner.offsetTop
    inner.style.transformOrigin = x + "px " + y + "px"
  }
  new MutationObserver((changes) => {
    for (const { target } of changes) {
      if (target.classList?.contains("active-popover")) requestAnimationFrame(() => aim(target))
    }
  }).observe(document.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  })
})()
`
config.plugins.transformers.push({
  name: "PreviewOrigin",
  externalResources: () => ({
    js: [{ script: previewOrigin, loadTime: "afterDOMReady", contentType: "inline" }],
  }),
})

config.plugins.transformers.push({
  name: "SearchClose",
  externalResources: () => ({
    js: [
      { script: searchClose, loadTime: "afterDOMReady", contentType: "inline" },
      { script: themeWash, loadTime: "afterDOMReady", contentType: "inline" },
      { script: sideNav, loadTime: "afterDOMReady", contentType: "inline" },
      { script: startAtTop, loadTime: "afterDOMReady", contentType: "inline" },
      { script: cornerIcons, loadTime: "afterDOMReady", contentType: "inline" },
      { script: previewFromTop, loadTime: "afterDOMReady", contentType: "inline" },
      { script: prefetchResults, loadTime: "afterDOMReady", contentType: "inline" },
    ],
  }),
})

config.plugins.transformers.push({
  name: "SubstackFootnotes",
  htmlPlugins: () => [
    () => (tree: any) => {
      visit(tree, "element", (node: any) => {
        if (node.properties?.dataFootnoteRef !== undefined) {
          const label = node.children[0]
          label.value = label.value.replace(/[[\]]/g, "")
        }
        if (node.tagName !== "section" || node.properties?.dataFootnotes === undefined) return

        // no "Footnotes" heading; the section keeps it as its accessible name
        node.properties.ariaLabel = "Footnotes"
        node.children = node.children.filter(
          (child: any) => child.tagName !== "h2" && child.tagName !== "hr",
        )
        visit(tree, "element", (ref: any) => {
          if (ref.properties?.dataFootnoteRef !== undefined) delete ref.properties.ariaDescribedBy
        })

        const list = node.children.find((child: any) => child.tagName === "ol")
        const notes = list.children.filter((child: any) => child.tagName === "li")
        notes.forEach((note: any, i: number) => {
          const text = note.children.find((child: any) => child.tagName === "p")
          const arrow = text?.children.find(
            (child: any) => child.properties?.dataFootnoteBackref !== undefined,
          )
          if (!arrow) return
          text.children = text.children.filter(
            (child: any) => child.properties?.dataFootnoteBackref === undefined,
          )
          text.children.unshift({
            type: "element",
            tagName: "sup",
            properties: {},
            children: [{ ...arrow, children: [{ type: "text", value: String(i + 1) }] }],
          })
        })
      })
    },
  ],
})
export default config

export const layout = await loadQuartzLayout({})
layout.defaults.header!.unshift(SiteName)
layout.defaults.left!.unshift(NotesTitle)
layout.defaults.left!.push(SideNav)
layout.defaults.afterBody = [...(layout.defaults.afterBody ?? []), RetroList]
layout.defaults.footer = [SiteFooter]

// meta line goes right after the article title
const beforeBody = layout.defaults.beforeBody!
beforeBody.splice(1, 0, Meta)
beforeBody.unshift(BackLink) // right above the page title

// the 404 page has the same name, sidebar and back link as every other page
layout.byPageType["404"] = { beforeBody: [BackLink], right: [] }
