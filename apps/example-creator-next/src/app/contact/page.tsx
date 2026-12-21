"use client";

import { useEffect, useState } from "react";
import { Mail, Globe, Brain } from "lucide-react";
import { FormBlock, loadForm, type PublicForm } from "@dyrected/plugin-form-builder/react";
import contactContent from "./contact-content.json";

const fallbackContactForm: PublicForm = {
  slug: "contact-us",
  name: "Contact us",
  submitLabel: "Broadcast Signal",
  successMessage: contactContent.success.description,
  fields: [
    { name: "fullName", label: "Identifier (Name)", type: "text", required: true, placeholder: "Present Self Name" },
    { name: "email", label: "Notification Coordinates (Email)", type: "email", required: true, placeholder: "present.you@example.com" },
    {
      name: "subject",
      label: "Transmission Target (Subject)",
      type: "select",
      required: true,
      options: contactContent.subjectOptions.map((option) => ({ label: option, value: option })),
    },
    { name: "message", label: "Signal Payload (Message)", type: "text", multiline: true, required: true, placeholder: "Write your signal message here..." },
  ],
};

const formClassNames = {
  root: "glass-panel border-white/5 rounded-3xl p-6 sm:p-8",
  form: "space-y-5",
  field: "space-y-1.5",
  label: "text-xs font-bold text-muted-foreground uppercase tracking-widest block",
  input: "w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:border-primary focus:outline-none",
  textarea: "w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:border-primary focus:outline-none min-h-28",
  select: "w-full rounded-xl bg-[#11111c] border border-white/10 px-4 py-2.5 text-sm text-white focus:border-primary focus:outline-none",
  error: "text-xs font-semibold text-accent",
  formError: "text-xs font-semibold text-accent",
  submit: "w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white hover:scale-102 transition-all shadow-lg disabled:opacity-60",
  success: "text-sm text-muted-foreground leading-relaxed text-center py-8",
};

export default function Contact() {
  const [form, setForm] = useState<PublicForm>(fallbackContactForm);

  useEffect(() => {
    let cancelled = false;
    loadForm("contact-us", { apiBase: "/dyrected" }).then(
      (loaded) => {
        if (!cancelled && loaded) setForm(loaded);
      },
      () => {
        // Keep the fallback definition when the API is not seeded yet.
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex-1 w-full bg-background pb-16">
      {/* Contact Hero */}
      <section className="py-16 md:py-24 border-b border-white/5 bg-linear-to-b from-[#0c0c16] to-background text-center">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/30 px-3.5 py-1.5 text-xs font-semibold text-primary glow-text-purple">
            <span>{contactContent.hero.badge}</span>
          </div>
          <h1 className="font-heading text-4xl sm:text-5xl font-extrabold text-white">
            {contactContent.hero.titlePrefix} <span className="text-gradient-purple-teal">{contactContent.hero.titleHighlight}</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {contactContent.hero.description}
          </p>
        </div>
      </section>

      {/* Main Grid */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 md:grid-cols-12 items-start max-w-5xl mx-auto">
            {/* Contact channels info */}
            <div className="md:col-span-5 space-y-8">
              <div className="space-y-4">
                <h3 className="font-heading text-xl font-bold text-white">
                  {contactContent.channelsIntro.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {contactContent.channelsIntro.description}
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-4 bg-white/5 border border-white/5 rounded-2xl p-4">
                  <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-primary/20 border border-primary/30 text-primary shrink-0">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{contactContent.channels[0].title}</h4>
                    <p className="text-xs text-muted-foreground mt-1">{contactContent.channels[0].detail}</p>
                  </div>
                </div>

                <div className="flex items-start gap-4 bg-white/5 border border-white/5 rounded-2xl p-4">
                  <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-secondary/20 border border-secondary/30 text-secondary shrink-0">
                    <Globe className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{contactContent.channels[1].title}</h4>
                    <p className="text-xs text-muted-foreground mt-1">{contactContent.channels[1].detail}</p>
                  </div>
                </div>

                <div className="flex items-start gap-4 bg-white/5 border border-white/5 rounded-2xl p-4">
                  <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-white shrink-0">
                    <Brain className="h-5 w-5 animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{contactContent.channels[2].title}</h4>
                    <p className="text-xs text-muted-foreground mt-1">
                      {contactContent.channels[2].detail}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Form Panel powered by @dyrected/plugin-form-builder */}
            <div className="md:col-span-7">
              <FormBlock
                form={form}
                submitUrl="/api/forms/submit"
                classNames={formClassNames}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
