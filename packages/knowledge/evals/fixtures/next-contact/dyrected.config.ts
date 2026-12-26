import { defineCollection, defineConfig, defineGlobal, defineSelectField, defineTextField, defineTextareaField } from '@dyrected/core'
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

const Testimonials = defineCollection({
  slug: 'testimonials',
  labels: { singular: 'Testimonial', plural: 'Testimonials' },
  admin: { icon: 'Quote', useAsTitle: 'author', defaultColumns: ['author'] },
  access: publicRead,
  fields: [
    defineTextField({ name: 'author', label: 'Author', required: true }),
    defineTextareaField({ name: 'quote', label: 'Quote', required: true }),
  ],
})

const Home = defineGlobal({
  slug: 'home',
  label: 'Home page',
  admin: { icon: 'House' },
  access: { read: true, update: 'user != null' },
  fields: [defineTextField({ name: 'headline', label: 'Headline' })],
  initialData: { headline: 'Bread baked this morning, at your door by eight.' },
})

export default defineConfig({
  collections: [Admins, Testimonials],
  globals: [Home],
  db: sqliteAdapter({ filename: './data.db' }),
  storage: localStorage({ uploadDir: './public/uploads', staticUrlPrefix: '/uploads' }),
})
