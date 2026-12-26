import type { ReactNode } from 'react'

/**
 * Turns the Fumadocs page tree into the docs sidebar: a few areas, each with a
 * short list of topics. URLs are never changed; this only groups them.
 */

/** A page link in the source tree. */
export interface NavPage {
  type: 'page'
  name: ReactNode
  url: string
}

/** A named block of pages inside a topic, such as "Choices" under Fields. */
export interface NavSubgroup {
  type: 'subgroup'
  key: string
  title: ReactNode
  pages: NavPage[]
}

/** A collapsible sidebar row that holds pages and subgroups. */
export interface NavTopic {
  type: 'topic'
  key: string
  title: ReactNode
  entries: Array<NavPage | NavSubgroup>
}

/** One top-level docs folder, such as `model-content`. */
export interface NavSection {
  /** The folder's URL segment, used to place it in an area. */
  slug: string
  title: ReactNode
  items: Array<NavTopic | NavPage>
}

type TreeNode =
  | { type: 'folder'; name: ReactNode; children: TreeNode[]; index?: NavPage }
  | { type: 'separator'; name?: ReactNode }
  | NavPage

export interface NavTree {
  children: unknown[]
}

export const AREAS = [
  { key: 'start', label: 'Start', sections: ['start-here', 'guides'] },
  { key: 'model', label: 'Model', sections: ['model-content'] },
  { key: 'admin', label: 'Admin', sections: ['editor-experience'] },
  { key: 'deliver', label: 'Deliver', sections: ['deliver-content'] },
  { key: 'deploy', label: 'Deploy', sections: ['deployment-and-operations', 'self-hosting', 'troubleshooting'] },
  { key: 'reference', label: 'Reference', sections: ['reference', 'examples-and-recipes'] },
] as const

export type AreaKey = (typeof AREAS)[number]['key']

export const FRAMEWORKS = [
  { key: 'nextjs', label: 'Next.js' },
  { key: 'nuxt', label: 'Nuxt' },
  { key: 'react', label: 'React' },
  { key: 'vue', label: 'Vue' },
] as const

export type FrameworkKey = (typeof FRAMEWORKS)[number]['key']

/** The area that lists a section. Unlisted folders land in Reference so none disappears. */
export function areaForSection(slug: string): AreaKey {
  return AREAS.find((area) => (area.sections as readonly string[]).includes(slug))?.key ?? 'reference'
}

export function areaForPath(pathname: string): AreaKey {
  const slug = pathname.split('/')[2]
  return slug ? areaForSection(slug) : 'start'
}

/** The framework whose guide a URL belongs to, if any. */
export function frameworkForUrl(url: string): FrameworkKey | null {
  const [, , section, folder] = url.split('/')
  if (section !== 'guides') return null
  return FRAMEWORKS.find((framework) => framework.key === folder)?.key ?? null
}

export function isPageActive(pathname: string, url: string): boolean {
  return pathname === url || pathname.startsWith(`${url}/`)
}

export function topicPages(topic: NavTopic): NavPage[] {
  return topic.entries.flatMap((entry) => (entry.type === 'page' ? [entry] : entry.pages))
}

function allPages(node: TreeNode): NavPage[] {
  if (node.type === 'page') return [node]
  if (node.type === 'separator') return []
  return [...(node.index ? [node.index] : []), ...node.children.flatMap(allPages)]
}

/** A sub-folder becomes a topic. Its separators and nested folders become subgroups. */
function folderTopic(node: Extract<TreeNode, { type: 'folder' }>, key: string): NavTopic {
  const entries: NavTopic['entries'] = node.index ? [node.index] : []
  let subgroup: NavSubgroup | null = null

  node.children.forEach((child, index) => {
    if (child.type === 'separator') {
      subgroup = child.name ? { type: 'subgroup', key: `${key}-${index}`, title: child.name, pages: [] } : null
      if (subgroup) entries.push(subgroup)
    } else if (child.type === 'page') {
      if (subgroup) subgroup.pages.push(child)
      else entries.push(child)
    } else {
      subgroup = null
      entries.push({ type: 'subgroup', key: `${key}-${index}`, title: child.name, pages: allPages(child) })
    }
  })

  return { type: 'topic', key, title: node.name, entries }
}

export function buildSections(tree: NavTree): NavSection[] {
  const folders = (tree.children as TreeNode[]).filter((node) => node.type === 'folder')

  return folders.map((folder, folderIndex) => {
    const slug = allPages(folder)[0]?.url.split('/')[2] ?? ''
    const items: NavSection['items'] = folder.index ? [folder.index] : []
    let separated: NavTopic | null = null

    folder.children.forEach((child, index) => {
      const key = `${folderIndex}-${index}`
      if (child.type === 'separator') {
        separated = child.name ? { type: 'topic', key, title: child.name, entries: [] } : null
        if (separated) items.push(separated)
      } else if (child.type === 'page') {
        if (separated) separated.entries.push(child)
        else items.push(child)
      } else {
        separated = null
        items.push(folderTopic(child, key))
      }
    })

    return { slug, title: folder.name, items }
  })
}

export interface AreaLink {
  key: AreaKey
  label: string
  url: string
}

/** Where each area tab leads: the first page of the first section it lists. */
export function areaLinks(sections: NavSection[]): AreaLink[] {
  return AREAS.flatMap(({ key, label, sections: slugs }) => {
    const first = slugs
      .flatMap((slug) => sections.filter((section) => section.slug === slug))
      .flatMap((section) => section.items)
      .flatMap((item) => (item.type === 'page' ? [item] : topicPages(item)))[0]
    return first ? [{ key, label, url: first.url }] : []
  })
}
