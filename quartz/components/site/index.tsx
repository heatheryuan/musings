// Components of this site, added to the layout in quartz.ts
import { QuartzComponent, QuartzComponentProps } from "../types"
import { Date, getDate } from "../Date"
import { FullSlug, pathToRoot, resolveRelative } from "../../util/path"

// the name goes to the main website; "notes." goes to the notes home page
export const SiteName: QuartzComponent = () => (
  <h2 class="page-title">
    <a href="https://heatheryuan.com/" data-router-ignore>
      Heather Yuan
    </a>
  </h2>
)

// every page but the home page gets a way back. The sidebar's pages go back to
// the home page; the pages under them go back to their sidebar page.
export const BackLink: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
  const slug = fileData.slug!
  if (slug === "index") return null
  const sections = ["retros/index", "philosophy/history-of-western-philosophy"]
  const section = sections.find((s) => s.split("/")[0] === slug.split("/")[0])
  const parent = section && section !== slug ? section : "index"
  return (
    <nav class="back-link" aria-label="Back">
      <a href={resolveRelative(slug, parent as FullSlug)}>← back</a>
    </nav>
  )
}

// the retros page lists them like heatheryuan.com/writing
export const RetroList: QuartzComponent = ({ cfg, fileData, allFiles }: QuartzComponentProps) => {
  if (fileData.slug !== "retros/index") return null
  const retros = allFiles
    .filter((f) => f.slug?.startsWith("retros/") && f.slug !== "retros/index")
    .map((f) => ({ file: f, date: getDate(f) }))
    .sort(
      (a, b) =>
        (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) ||
        b.file.slug!.localeCompare(a.file.slug!),
    )

  return (
    <ul class="retro-list">
      {retros.map(({ file, date }) => (
        <li>
          <a
            href={resolveRelative(fileData.slug!, file.slug!)}
            class="internal"
            data-no-popover="true"
          >
            <span>{file.frontmatter?.title?.replace(/\s*\[\d{4}\]$/, "")}</span>
            {date && <Date date={date} locale={cfg.locale} />}
          </a>
        </li>
      ))}
    </ul>
  )
}

export const NotesTitle: QuartzComponent = ({ fileData }: QuartzComponentProps) => (
  <a class="notes-title" href={pathToRoot(fileData.slug!)}>
    notes.
  </a>
)

// subtitle and publish date, both from frontmatter; hideDate turns the date off
export const Meta: QuartzComponent = ({ cfg, fileData }: QuartzComponentProps) => {
  if (!fileData.text) return null
  const date = fileData.frontmatter?.hideDate ? undefined : getDate(fileData)
  const subtitle = fileData.frontmatter?.subtitle as string | undefined

  return (
    <>
      {subtitle && <p class="subtitle">{subtitle}</p>}
      {date && (
        <p class="content-meta">
          <Date date={date} locale={cfg.locale} />
        </p>
      )}
    </>
  )
}

// the footer of heatheryuan.com
const links = [
  ["email", "mailto:heather@heatheryuan.com"],
  ["instagram", "https://www.instagram.com/heather.yuan/"],
  ["substack", "https://heatheryuan.substack.com/"],
  ["tiktok", "https://www.tiktok.com/@heatheryuann"],
  ["youtube", "https://www.youtube.com/@heatheryuann"],
  ["twitter", "https://x.com/heatheryuann"],
  ["linkedin", "https://www.linkedin.com/in/heatheryuan/"],
]

export const SiteFooter: QuartzComponent = () => (
  <footer>
    {links.map(([name, href]) => (
      <a href={href} target={href.startsWith("mailto:") ? undefined : "_blank"}>
        {name}
      </a>
    ))}
    <p class="copyright">© {new globalThis.Date().getFullYear()} Heather Yuan</p>
  </footer>
)

// The sidebar, built into each page so it is there from the first paint.
// Order: retros, philosophy, other folders, the dinner note, then other pages.
export const SideNav: QuartzComponent = ({ fileData, allFiles }: QuartzComponentProps) => {
  const slugs = new Map<string, string>()
  for (const f of allFiles) {
    if (f.slug && f.filePath) slugs.set(f.slug, f.frontmatter?.title ?? f.slug)
  }
  const folders = new Set<string>()
  const pages: [string, string][] = []
  for (const [slug, title] of slugs) {
    const [top, ...rest] = slug.split("/")
    if (["tags", "secret", "templates"].includes(top)) continue
    if (rest.length) folders.add(top)
    else if (slug !== "index") pages.push([slug, title])
  }

  const items: [string, string][] = []
  if (folders.delete("retros")) items.push(["retros/index", "retros"])
  // philosophy shows as its top page only; the rest is reached through links
  if (folders.delete("philosophy")) {
    items.push(["philosophy/history-of-western-philosophy", "philosophy"])
  }
  for (const folder of [...folders].sort()) items.push([`${folder}/index`, folder])
  const rank = (slug: string) => (slug === "dinner-at-cheddar's" ? 0 : 1)
  items.push(
    ...pages.sort(([a, x], [b, y]) => rank(a) - rank(b) || x.localeCompare(y)),
  )

  return (
    <div class="sidenav">
      <button type="button" class="nav-toggle" aria-label="Menu" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <nav aria-label="Notes">
        <ul>
          {items.map(([slug, title]) => (
            <li>
              <a
                href={resolveRelative(fileData.slug!, slug as FullSlug)}
                class={fileData.slug === slug ? "active" : undefined}
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
