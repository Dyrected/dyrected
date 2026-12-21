<script setup lang="ts">
import { FormBlock } from '@dyrected/plugin-form-builder/vue'
import { loadForm, type PublicForm } from '@dyrected/plugin-form-builder/client'

useHead({
  title: 'Contact — SnackTrack Pro',
  meta: [{ name: 'description', content: 'Talk to our Sales team, Support desk, or dedicated Snack Concierge.' }],
})

const fallbackForm: PublicForm = {
  slug: 'contact-us',
  name: 'Request a Snack Demo',
  submitLabel: 'Request Snack Demo',
  successMessage: 'Request received. A member of our Snack Intelligence team will contact you within 1 business day.',
  fields: [
    { name: 'name', label: 'Full Name', type: 'text', required: true, placeholder: 'Rebecca Holtsworth' },
    { name: 'company', label: 'Company Name', type: 'text', required: true, placeholder: 'Meridian Consulting Group' },
    {
      name: 'drawers',
      label: 'Number of Snack Drawers',
      type: 'select',
      required: true,
      placeholder: 'Select drawer count',
      options: [
        { value: '1', label: '1 drawer (just getting started)' },
        { value: '2-5', label: '2–5 drawers (growing team)' },
        { value: '6-10', label: '6–10 drawers (mid-market)' },
        { value: '11-50', label: '11–50 drawers (enterprise)' },
        { value: '50+', label: '50+ drawers (we have a problem)' },
      ],
    },
    {
      name: 'message',
      label: 'Tell us about your snack situation',
      type: 'text',
      multiline: true,
      required: true,
      placeholder: "We're a 400-person consulting firm with 12 floors of unmanaged snack drawers.",
    },
  ],
}

const form = ref<PublicForm>(fallbackForm)
const runtimeConfig = useRuntimeConfig()

onMounted(async () => {
  try {
    const apiBase = (runtimeConfig.public?.dyrected as { baseUrl?: string } | undefined)?.baseUrl || '/dyrected'
    const loaded = await loadForm('contact-us', { apiBase })
    if (loaded) form.value = loaded
  } catch {
    // Keep the fallback definition when the API is not seeded yet.
  }
})

const formClassNames = {
  form: 'space-y-5',
  field: 'space-y-1.5',
  label: 'block text-muted-foreground text-sm font-medium',
  input: 'w-full bg-muted border border-border rounded-lg px-4 py-3 text-foreground text-sm placeholder-muted-foreground focus:outline-none focus:border-intelligence/50 transition-colors',
  textarea: 'w-full bg-muted border border-border rounded-lg px-4 py-3 text-foreground text-sm placeholder-muted-foreground focus:outline-none focus:border-intelligence/50 transition-colors resize-none min-h-28',
  select: 'w-full bg-muted border border-border rounded-lg px-4 py-3 text-foreground text-sm focus:outline-none focus:border-intelligence/50 transition-colors',
  error: 'mt-1 text-red-400 text-xs',
  formError: 'text-red-400 text-xs font-medium',
  submit: 'w-full py-3.5 bg-primary text-primary-foreground font-black rounded hover:bg-primary/90 transition-colors text-sm disabled:opacity-60 disabled:cursor-not-allowed',
  success: 'text-center py-10 text-muted-foreground text-sm',
}

const contacts = [
  {
    label: 'Sales',
    email: 'sales@snacktrack.pro',
    desc: 'For new business inquiries, demos, and enterprise proposals. We respond within 1 business day.',
    icon: `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />`,
  },
  {
    label: 'Support',
    email: 'support@snacktrack.pro',
    desc: 'For existing customers experiencing snack data issues, CrunchGPT anomalies, or alert failures.',
    icon: `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />`,
  },
  {
    label: 'Snack Concierge',
    email: 'concierge@snacktrack.pro',
    desc: 'Enterprise Snack Suite customers only. Your dedicated analyst is available Mon–Fri, 8 AM–8 PM ET.',
    icon: `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />`,
  },
]

const offices = [
  {
    city: 'San Francisco (HQ)',
    address: '550 Snack Market Street, Suite 1400\nSan Francisco, CA 94105',
  },
  {
    city: 'New York',
    address: '1 Crunch Plaza, 42nd Floor\nNew York, NY 10036',
  },
  {
    city: 'London',
    address: '25 Pretzel Lane, Level 8\nLondon, EC2A 4BQ, UK',
  },
  {
    city: 'Singapore',
    address: '1 Marina Bay Munchies Tower\nSingapore 018989',
  },
]
</script>

<template>
  <div>
    <!-- Hero -->
    <HeroSection
      eyebrow="Get In Touch"
      headline="Let's talk about your snack infrastructure."
      subheadline="Our team is standing by to assess your snack situation, walk you through a live demo, or simply listen to your pain."
      :primary-cta="''"
    />

    <!-- Form + contact options -->
    <section class="py-4 px-6 pb-20">
      <div class="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12">
        <!-- Contact form powered by @dyrected/plugin-form-builder -->
        <div class="bg-card border border-border rounded-xl p-8">
          <h2 class="text-foreground font-black text-xl mb-6">Request a Snack Demo</h2>
          <FormBlock
            :form="form"
            submit-url="/api/forms/submit"
            :class-names="formClassNames"
          />
          <p class="mt-5 text-muted-foreground text-xs text-center">By submitting, you agree to receive snack-related communications. You can unsubscribe at any time by emailing unsubscribe@snacktrack.pro.</p>
        </div>

        <!-- Contact option cards -->
        <div class="space-y-4">
          <div
            v-for="contact in contacts"
            :key="contact.label"
            class="bg-card border border-border rounded-xl p-6 hover:border-intelligence/20 transition-colors"
          >
            <div class="flex items-start gap-4">
              <div class="w-10 h-10 bg-intelligence/10 border border-intelligence/20 rounded-lg flex items-center justify-center shrink-0">
                <svg class="w-5 h-5 text-intelligence" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path v-html="contact.icon" />
                </svg>
              </div>
              <div>
                <h3 class="text-foreground font-bold text-sm mb-1">{{ contact.label }}</h3>
                <a :href="`mailto:${contact.email}`" class="text-intelligence text-sm hover:underline">{{ contact.email }}</a>
                <p class="text-muted-foreground text-xs mt-2 leading-relaxed">{{ contact.desc }}</p>
              </div>
            </div>
          </div>

          <!-- Office locations -->
          <div class="bg-card border border-border rounded-xl p-6">
            <h3 class="text-foreground font-bold text-sm mb-5">Global Offices</h3>
            <div class="grid grid-cols-2 gap-4">
              <div v-for="office in offices" :key="office.city" class="space-y-1">
                <p class="text-intelligence text-xs font-bold uppercase tracking-wide">{{ office.city }}</p>
                <p class="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">{{ office.address }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
