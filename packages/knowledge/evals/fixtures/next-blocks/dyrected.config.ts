import { defineBlock, defineBlocksField, defineCollection, defineConfig, defineSelectField, defineTextField, defineTextareaField } from '@dyrected/core'
import { sqliteAdapter } from '@dyrected/db-sqlite'
import { localStorage } from '@dyrected/storage-local'

const publicRead = { read: true, create: 'user != null', update: 'user != null', delete: 'user != null' }

const Admins = defineCollection({
  slug: '__admins',
  labels: { singular: 'Admin', plural: 'Admins' },
  auth: true,
  admin: { icon: 'Users', useAsTitle: 'name' },
  access: { read: "'admin' in user.roles", create: "'admin' in user.roles", update: "'admin' in user.roles", delete: "'admin' in user.roles" },
  fields: [
    defineTextField({ name: 'name', label: 'Name', required: true }),
    defineSelectField({ name: 'roles', label: 'Roles', options: ['admin', 'editor'], defaultValue: 'editor' }),
  ],
})

const Hero = defineBlock({
  slug: 'hero',
  labels: { singular: 'Top section', plural: 'Top sections' },
  fields: [
    defineTextField({ name: 'heading', label: 'Headline' }),
    defineTextareaField({ name: 'intro', label: 'Introduction' }),
    defineTextField({ name: 'photo', label: 'Photo address' }),
  ],
})

const Pages = defineCollection({
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Pages' },
  admin: { icon: 'FileText', useAsTitle: 'title' },
  access: publicRead,
  fields: [
    defineTextField({ name: 'title', label: 'Title', required: true }),
    defineTextField({ name: 'slug', label: 'Web address', required: true, unique: true }),
    defineBlocksField({ name: 'layout', label: 'Sections', blocks: [Hero] }),
  ],
  initialDataKey: 'slug',
  initialData: [
    { title: 'Home', slug: 'home', layout: [{ blockType: 'hero', heading: 'Bread baked this morning.', intro: 'At your door by eight.', photo: '/loaves.png' }] },
    { title: 'About', slug: 'about', layout: [{ blockType: 'hero', heading: 'About us', intro: 'Ade and Jo started in 2019 with one borrowed oven.', photo: '/loaves.png' }] },
  ],
})

export default defineConfig({
  collections: [Admins, Pages],
  globals: [],
  db: sqliteAdapter({ filename: './data.db' }),
  storage: localStorage({ uploadDir: './public/uploads', staticUrlPrefix: '/uploads' }),
})
