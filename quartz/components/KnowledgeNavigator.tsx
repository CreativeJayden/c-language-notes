import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

const isTopicPage = (slug: string) =>
  slug !== "index" && slug !== "404" && !slug.startsWith("tags/") && !slug.endsWith("/index")

const KnowledgeNavigator: QuartzComponent = ({ fileData, displayClass }: QuartzComponentProps) => {
  const slug = (fileData.slug ?? "").toLowerCase()
  if (!isTopicPage(slug)) return null

  return (
    <nav
      class={[displayClass, "knowledge-sequence", "knowledge-sequence--top"]
        .filter(Boolean)
        .join(" ")}
      aria-label="文章翻页"
      data-knowledge-sequence="top"
    />
  )
}

KnowledgeNavigator.beforeDOMLoaded = `
(() => {
  const originalScrollIntoView = Element.prototype.scrollIntoView

  const hideExplorerArrows = () => {
    document.querySelectorAll("#template-folder .folder-icon").forEach((icon) => icon.remove())
    document.querySelector(".explorer .title-button .fold")?.remove()
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hideExplorerArrows, { once: true })
  } else {
    hideExplorerArrows()
  }

  Element.prototype.scrollIntoView = function (...args) {
    if (!(this instanceof Element) || !this.closest(".explorer")) {
      return originalScrollIntoView.apply(this, args)
    }

    const scroller = this.closest(".explorer-content")
    if (!(scroller instanceof HTMLElement)) return

    const itemRect = this.getBoundingClientRect()
    const scrollerRect = scroller.getBoundingClientRect()
    if (itemRect.top < scrollerRect.top || itemRect.bottom > scrollerRect.bottom) {
      scroller.scrollTop += itemRect.top - scrollerRect.top - scroller.clientHeight / 2
    }
  }
})()
`

KnowledgeNavigator.afterDOMLoaded = `
(() => {
  const sequenceRuntimeKey = "__knowledgeSequenceRuntime"
  if (window[sequenceRuntimeKey]) return
  window[sequenceRuntimeKey] = true

  const isTopicSlug = (slug) =>
    Boolean(slug) &&
    slug !== "index" &&
    slug !== "404" &&
    !slug.startsWith("tags/") &&
    !slug.endsWith("/index")

  const moduleForSlug = (slug) => {
    const normalized = slug.toLowerCase()
    if (normalized.startsWith("智能硬件/")) return "hardware"
    if (normalized.startsWith("linux系统编程/")) return "linux"
    if (/^\\d+\\./.test(normalized.split("/")[0] || "")) return "c"
    return undefined
  }

  const moduleRank = (slug) => {
    const module = moduleForSlug(slug)
    if (module === "c") return 0
    if (module === "linux") return 1
    if (module === "hardware") return 2
    return 3
  }

  let indexPromise
  let activeModuleForExplorer
  const observedExplorers = new WeakSet()

  const getSequenceIndex = async () => {
    if (!indexPromise) {
      const staticRoot = window.quartzStaticUrl
        ? new URL(window.quartzStaticUrl)
        : new URL("static/", window.location.href)
      indexPromise = fetch(new URL("contentIndex.json", staticRoot))
        .then((response) => {
          if (!response.ok) throw new Error("HTTP " + response.status)
          return response.json()
        })
        .then((payload) => {
          if (payload && payload.content && typeof payload.content === "object") {
            return payload.content
          }
          return payload
        })
        .catch(() => ({}))
    }
    return indexPromise
  }

  const getPageSlug = () =>
    (document.body?.dataset.slug || "").toLowerCase()

  const layoutKnowledgeHeader = () => {
    const header = document.querySelector("#quartz-body > header")
    if (!(header instanceof HTMLElement) || header.dataset.knowledgeHeaderReady === "true") {
      return
    }

    const toolbar = header.querySelector(":scope > .flex-component")
    const pageTitle = header.querySelector(".page-title")
    const search = header.querySelector(".search")
    const darkmode = header.querySelector(".darkmode")
    const skin = header.querySelector(".skin-switcher")
    if (
      !(toolbar instanceof HTMLElement) ||
      !(pageTitle instanceof HTMLElement) ||
      !(search instanceof HTMLElement) ||
      !(darkmode instanceof HTMLElement) ||
      !(skin instanceof HTMLElement)
    ) {
      return
    }

    const leftSlot = document.createElement("div")
    leftSlot.className = "knowledge-header-slot knowledge-header-slot--left"
    const rightSlot = document.createElement("div")
    rightSlot.className = "knowledge-header-slot knowledge-header-slot--right"

    leftSlot.appendChild(search)
    rightSlot.append(darkmode, skin)
    pageTitle.insertAdjacentElement("beforebegin", leftSlot)
    pageTitle.insertAdjacentElement("afterend", rightSlot)
    toolbar.remove()
    header.dataset.knowledgeHeaderReady = "true"
  }

  const syncActiveModule = () => {
    const slug = getPageSlug()
    const fromSlug = moduleForSlug(slug)
    const decodedHash = decodeURIComponent(window.location.hash).toLowerCase()
    const fromHash = decodedHash.includes("linux")
      ? "linux"
      : decodedHash.includes("智能硬件") || decodedHash.includes("hardware")
        ? "hardware"
      : decodedHash.includes("c语言")
        ? "c"
        : undefined
    const isHome = slug === "index"
    const activeModule = fromSlug || (isHome ? "c" : undefined)
    activeModuleForExplorer = activeModule

    document.body.classList.toggle("knowledge-home", isHome)
    if (isHome) document.body.dataset.homeModule = activeModule || ""

    document.querySelectorAll("[data-knowledge-module]").forEach((link) => {
      const isActive = link.dataset.knowledgeModule === activeModule
      link.classList.toggle("is-active", isActive)
      if (isActive) {
        link.setAttribute("aria-current", "page")
      } else {
        link.removeAttribute("aria-current")
      }
    })

    filterExplorer()
  }

  const filterExplorer = () => {
    const list = document.querySelector(".explorer-content #list-0")
    if (!(list instanceof HTMLElement)) return
    buildExplorerGroups()
    replaceFolderTitleButtons(list)

    Array.from(list.querySelectorAll(":scope > [data-directory-module]")).forEach((group) => {
      if (!(group instanceof HTMLElement)) return
      const groupModule = group.dataset.directoryModule
      const isActive = groupModule === activeModuleForExplorer
      group.hidden = Boolean(activeModuleForExplorer) && !isActive
      setExplorerGroupOpen(group, Boolean(activeModuleForExplorer) && isActive)
    })
  }

  const replaceFolderTitleButtons = (root) => {
    root.querySelectorAll(".folder-container").forEach((folder) => {
      const button = folder.querySelector(".folder-button")
      if (!(button instanceof HTMLButtonElement)) return
      const title = button.querySelector(".folder-title")
      const heading = document.createElement("span")
      heading.className = "knowledge-folder-title"
      heading.textContent = title?.textContent || ""
      button.replaceWith(heading)

      const outer = folder.parentElement?.querySelector(":scope > .folder-outer")
      outer?.classList.add("open")
    })
  }

  const setExplorerGroupOpen = (group, open) => {
    const button = group.querySelector(".knowledge-directory-module__toggle")
    const body = group.querySelector(".knowledge-directory-module__body")
    if (!(button instanceof HTMLButtonElement) || !(body instanceof HTMLElement)) return

    button.setAttribute("aria-expanded", String(open))
    group.classList.toggle("is-collapsed", !open)
    body.hidden = !open
    body.classList.toggle("open", open)
  }

  const buildExplorerGroups = () => {
    const list = document.querySelector(".explorer-content #list-0")
    if (!(list instanceof HTMLElement)) return
    if (list.querySelector(":scope > [data-directory-module]")) return

    const cItems = []
    const linuxItems = []
    const hardwareItems = []
    let iconTemplate

    Array.from(list.children).forEach((item) => {
      if (!(item instanceof HTMLElement) || item.classList.contains("overflow-end")) return
      const folder = item.querySelector("[data-folderpath]")
      if (!(folder instanceof HTMLElement)) return

      const path = (folder.dataset.folderpath || "").toLowerCase()
      iconTemplate ||= item.querySelector(".folder-icon")?.cloneNode(true)

      if (path.startsWith("智能硬件/")) {
        hardwareItems.push(
          ...Array.from(
            item.querySelectorAll(
              ":scope > .folder-outer > .content > li",
            ),
          ),
        )
        item.remove()
        return
      }

      if (path.startsWith("linux系统编程/")) {
        linuxItems.push(
          ...Array.from(
            item.querySelectorAll(
              ":scope > .folder-outer > .content > li",
            ),
          ),
        )
        item.remove()
        return
      }

      if (/^\\d+\\./.test(path.split("/")[0] || "")) cItems.push(item)
    })

    if (cItems.length === 0 && linuxItems.length === 0 && hardwareItems.length === 0) return

    const overflowEnd = list.querySelector(":scope > .overflow-end")
    const makeGroup = (module, title, items) => {
      const group = document.createElement("li")
      group.className = "knowledge-directory-module is-collapsed"
      group.dataset.directoryModule = module

      const header = document.createElement("div")
      header.className =
        "folder-container nav-folder-title tree-item-self knowledge-directory-module__header"

      if (iconTemplate instanceof SVGElement) header.appendChild(iconTemplate.cloneNode(true))

      const headerContent = document.createElement("div")
      const button = document.createElement("button")
      button.type = "button"
      button.className = "knowledge-directory-module__toggle"
      button.setAttribute("aria-expanded", "false")

      const label = document.createElement("span")
      label.className = "folder-title"
      label.textContent = title
      button.appendChild(label)
      headerContent.appendChild(button)
      header.appendChild(headerContent)

      const outer = document.createElement("div")
      outer.className = "folder-outer knowledge-directory-module__body"
      outer.hidden = true
      const nestedList = document.createElement("ul")
      nestedList.className = "content tree-item-children"
      nestedList.append(...items)
      outer.appendChild(nestedList)

      group.append(header, outer)
      button.addEventListener("click", () => {
        setExplorerGroupOpen(
          group,
          button.getAttribute("aria-expanded") !== "true",
        )
      })

      return group
    }

    const cGroup = makeGroup("c", "C 语言", cItems)
    const linuxGroup = makeGroup("linux", "Linux 系统编程", linuxItems)
    const hardwareGroup = makeGroup("hardware", "智能硬件", hardwareItems)
    list.insertBefore(cGroup, overflowEnd || null)
    list.insertBefore(linuxGroup, overflowEnd || null)
    list.insertBefore(hardwareGroup, overflowEnd || null)
  }

  const observeExplorer = () => {
    const explorer = document.querySelector(".explorer-content")
    if (!(explorer instanceof HTMLElement) || observedExplorers.has(explorer)) return

    observedExplorers.add(explorer)
    new MutationObserver(filterExplorer).observe(explorer, {
      childList: true,
      subtree: true,
    })
    filterExplorer()
  }

  const markLegacyNavigation = () => {
    document.querySelectorAll("article table").forEach((table) => {
      const text = table.textContent || ""
      if (!text.includes("上一页：") && !text.includes("下一页：")) return
      const wrapper = table.closest(".table-container") || table
      wrapper.classList.add("legacy-sequence-nav")
    })
  }

  const createSide = (direction, page) => {
    const label = direction === "previous" ? "上一页" : "下一页"
    const arrow = direction === "previous" ? "←" : "→"

    if (!page) {
      const empty = document.createElement("span")
      empty.className = "knowledge-sequence__item knowledge-sequence__item--empty"
      empty.setAttribute("aria-disabled", "true")
      empty.textContent =
        direction === "previous" ? "已经是第一篇" : "已经是最后一篇"
      return empty
    }

    const link = document.createElement("a")
    link.className = "knowledge-sequence__item"
    link.dataset.direction = direction

    const labelNode = document.createElement("span")
    labelNode.className = "knowledge-sequence__label"
    labelNode.textContent = direction === "previous" ? arrow + " " + label : label + " " + arrow

    const titleNode = document.createElement("strong")
    titleNode.className = "knowledge-sequence__title"
    titleNode.textContent = page.title || page.slug

    const basePath = (document.body?.dataset.basepath || "").replace(/\\/$/, "")
    link.href = basePath + "/" + page.slug + ".html"
    link.append(labelNode, titleNode)
    return link
  }

  const renderSequence = async () => {
    const top = document.querySelector('[data-knowledge-sequence="top"]')
    const slug = getPageSlug()
    if (!top || !isTopicSlug(slug)) return

    const index = await getSequenceIndex()
    const allPages = Object.entries(index)
      .filter(([entrySlug]) => isTopicSlug(entrySlug))
      .map(([entrySlug, page]) => ({
        slug: entrySlug,
        title: page && typeof page.title === "string" ? page.title : entrySlug,
      }))
      .sort((left, right) => {
        const rankDifference = moduleRank(left.slug) - moduleRank(right.slug)
        if (rankDifference !== 0) return rankDifference
        return left.slug.localeCompare(right.slug, "zh-CN", {
          numeric: true,
          sensitivity: "base",
        })
      })
    const activeModule = moduleForSlug(slug)
    const pages = activeModule
      ? allPages.filter((page) => moduleForSlug(page.slug) === activeModule)
      : allPages

    const currentIndex = pages.findIndex((page) => page.slug === slug)
    if (currentIndex < 0) return

    let bottom = document.querySelector('[data-knowledge-sequence="bottom"]')
    if (!bottom) {
      bottom = document.createElement("nav")
      bottom.className = "knowledge-sequence knowledge-sequence--bottom"
      bottom.setAttribute("aria-label", "文章翻页")
      bottom.dataset.knowledgeSequence = "bottom"
      const footer = document.querySelector(".center > .page-footer")
      if (footer) footer.prepend(bottom)
    }

    const previous = pages[currentIndex - 1]
    const next = pages[currentIndex + 1]
    const update = (nav) => {
      if (!(nav instanceof HTMLElement)) return
      nav.replaceChildren(createSide("previous", previous), createSide("next", next))
    }

    update(top)
    update(bottom)
    markLegacyNavigation()
    document.body.classList.add("knowledge-sequence-ready")
  }

  const run = () => {
    layoutKnowledgeHeader()
    syncActiveModule()
    document.querySelectorAll(".explorer .title-button .fold").forEach((icon) => icon.remove())
    observeExplorer()
    void renderSequence()
  }

  document.addEventListener("nav", run)
  document.addEventListener("render", run)
  document.addEventListener("click", (event) => {
    const target = event.target
    if (target instanceof Element && target.closest("[data-knowledge-module]")) {
      window.setTimeout(syncActiveModule, 0)
    }
  })
  window.addEventListener("hashchange", syncActiveModule)
  window.addEventListener("popstate", syncActiveModule)
  run()
})()
`

export default (() => KnowledgeNavigator) satisfies QuartzComponentConstructor
