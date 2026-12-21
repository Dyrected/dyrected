"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Globe,
  HelpCircle,
  ShieldAlert,
  Sparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { FormBlock, type FormBlockClassNames } from "@dyrected/plugin-form-builder/react";
import { SERVICES } from "@/lib/storage";
import servicesContent from "@/app/services/services-content.json";

export type PageBlock = { blockType?: string } & Record<string, any>;

export const creatorFormClassNames: FormBlockClassNames = {
  root: "glass-panel border-white/10 rounded-3xl p-6 sm:p-8",
  title: "font-heading text-2xl sm:text-3xl font-extrabold text-white mb-2",
  description: "text-sm text-muted-foreground mb-6 leading-relaxed",
  form: "space-y-5",
  field: "space-y-1.5",
  label: "text-xs font-bold text-muted-foreground uppercase tracking-widest block",
  input: "w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:border-primary focus:outline-none",
  textarea: "w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:border-primary focus:outline-none min-h-28",
  select: "w-full rounded-xl bg-[#11111c] border border-white/10 px-4 py-2.5 text-sm text-white focus:border-primary focus:outline-none",
  checkboxWrap: "flex items-center gap-2.5 text-sm text-white cursor-pointer",
  checkbox: "h-4 w-4 rounded border-white/20 bg-white/5 accent-primary",
  fileInput:
    "w-full rounded-xl bg-white/5 border border-dashed border-white/20 px-4 py-3 text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white",
  help: "text-xs text-muted-foreground",
  error: "text-xs font-semibold text-accent",
  formError: "text-xs font-semibold text-accent",
  submit:
    "w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white hover:scale-102 transition-all shadow-lg disabled:opacity-60",
  success: "text-sm text-muted-foreground leading-relaxed text-center py-8",
  loading: "text-sm text-muted-foreground text-center py-8",
};

const iconMap: Record<string, LucideIcon> = {
  Compass,
  Award,
  Globe,
};

function getServiceIcon(id: string) {
  switch (id) {
    case "future-alignment":
      return Sparkles;
    case "timeline-upgrade":
      return Zap;
    default:
      return ShieldAlert;
  }
}

function getServiceStyle(id: string) {
  switch (id) {
    case "timeline-upgrade":
      return {
        cardClass: "glass-panel-glow border-primary/30 relative",
        btnClass: "bg-primary text-white hover:scale-105",
      };
    case "anti-procrastination":
      return {
        cardClass: "glass-panel-glow-lime border-secondary/30 relative",
        btnClass: "bg-secondary text-black hover:scale-105",
      };
    default:
      return {
        cardClass: "bg-white/5 border-white/10",
        btnClass: "bg-white/10 text-white hover:bg-white/20 hover:scale-105",
      };
  }
}

function resolveImageUrl(image: unknown): string | undefined {
  if (!image || typeof image !== "object") return undefined;
  const img = image as { asset?: { url?: unknown }; src?: unknown };
  const candidate =
    typeof img.asset?.url === "string" && img.asset.url.trim()
      ? img.asset.url.trim()
      : typeof img.src === "string"
        ? img.src.trim()
        : "";
  if (!candidate) return undefined;
  if (candidate.startsWith("/") || candidate.startsWith("https://") || candidate.startsWith("http://")) {
    return candidate;
  }
  return undefined;
}

export function PageHero({ hero, title }: { hero?: Record<string, any>; title?: string }) {
  const badge = typeof hero?.badge === "string" ? hero.badge : "";
  const titlePrefix = typeof hero?.titlePrefix === "string" ? hero.titlePrefix : "";
  const titleHighlight = typeof hero?.titleHighlight === "string" ? hero.titleHighlight : "";
  const description = typeof hero?.description === "string" ? hero.description : "";
  const actions = Array.isArray(hero?.actions) ? hero.actions : [];

  return (
    <section className="py-16 md:py-24 border-b border-white/5 bg-linear-to-b from-[#0c0c16] to-background text-center">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        {badge && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/30 px-3.5 py-1.5 text-xs font-semibold text-primary glow-text-purple">
            <span>{badge}</span>
          </div>
        )}
        <h1 className="font-heading text-4xl sm:text-5xl font-extrabold text-white">
          {titlePrefix || titleHighlight ? (
            <>
              {titlePrefix}
              {titlePrefix && titleHighlight ? " " : ""}
              {titleHighlight && <span className="text-gradient-purple-teal">{titleHighlight}</span>}
            </>
          ) : (
            title
          )}
        </h1>
        {description && (
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {description}
          </p>
        )}
        {actions.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-2">
            {actions.map((action: Record<string, any>, idx: number) => {
              const isPrimary = action.variant !== "secondary";
              return (
                <Link
                  key={`${action.href ?? idx}-${idx}`}
                  href={typeof action.href === "string" ? action.href : "#"}
                  className={
                    isPrimary
                      ? "inline-flex items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-violet-600 px-8 py-3.5 text-sm font-bold text-white shadow-lg hover:scale-105 transition-all"
                      : "inline-flex items-center justify-center gap-2 rounded-full border border-white/10 px-8 py-3.5 text-sm font-bold text-white bg-white/5 hover:bg-white/10 transition-all hover:scale-105"
                  }
                >
                  <span>{action.label}</span>
                  {isPrimary && <ArrowRight className="h-4 w-4" />}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function FaqSection({ block }: { block: PageBlock }) {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const items = Array.isArray(block.list) ? block.list : [];
  const titlePrefix = typeof block.titlePrefix === "string" ? block.titlePrefix : "";
  const titleHighlight = typeof block.titleHighlight === "string" ? block.titleHighlight : "";
  const plainTitle = typeof block.title === "string" ? block.title : "";

  return (
    <section id="faq" className="py-16 md:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center space-y-4">
          <h2 className="font-heading text-3xl font-extrabold text-white flex items-center justify-center gap-2">
            <HelpCircle className="h-7 w-7 text-primary animate-pulse" />
            <span>
              {titlePrefix || titleHighlight ? (
                <>
                  {titlePrefix}
                  {titlePrefix && titleHighlight ? " " : ""}
                  {titleHighlight && <span className="text-gradient-purple-teal">{titleHighlight}</span>}
                </>
              ) : (
                plainTitle || "Frequently Asked Questions"
              )}
            </span>
          </h2>
          {block.description && <p className="text-muted-foreground text-sm">{block.description}</p>}
        </div>

        <div className="space-y-4">
          {items.map((faq: { q?: string; a?: string }, idx: number) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between p-5 text-left text-white font-semibold hover:bg-white/5 transition-colors focus:outline-none"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="p-5 pt-0 text-sm text-muted-foreground leading-relaxed border-t border-white/5 bg-black/20">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function renderBlock(block: PageBlock, index: number) {
  switch (block.blockType) {
    case "form-builder_form": {
      if (!block.form) return null;
      return (
        <section key={`form-${index}`} className="py-16">
          <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
            <FormBlock
              form={block.form}
              showHeader
              submitUrl="/api/forms/submit"
              apiBase="/dyrected"
              classNames={creatorFormClassNames}
            />
          </div>
        </section>
      );
    }

    case "serviceCopy": {
      const grid = { ...servicesContent.serviceGrid, ...(block.serviceGrid ?? {}) };
      const warning = { ...servicesContent.warningCallout, ...(block.warningCallout ?? {}) };

      return (
        <div key={`serviceCopy-${index}`}>
          <section className="py-16">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid gap-8 md:grid-cols-3 items-stretch">
                {SERVICES.map((s) => {
                  const Icon = getServiceIcon(s.id);
                  const style = getServiceStyle(s.id);
                  const isPopular = s.id === "timeline-upgrade";

                  return (
                    <div
                      key={s.id}
                      className={`rounded-3xl border p-8 flex flex-col justify-between transition-all duration-300 ${style.cardClass}`}
                    >
                      {isPopular && (
                        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-bold text-white tracking-wider uppercase">
                          {grid.popularLabel}
                        </div>
                      )}

                      <div className="space-y-6">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="h-12 w-12 flex items-center justify-center rounded-2xl bg-white/5 border border-white/10 text-primary">
                              <Icon className="h-6 w-6" />
                            </div>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Clock className="h-4 w-4" />
                              <span>{s.duration}</span>
                            </div>
                          </div>
                          <h3 className="font-heading text-xl font-bold text-white mt-2">{s.name}</h3>
                          <p className="text-sm text-muted-foreground leading-relaxed">{s.description}</p>
                        </div>

                        <div className="flex items-baseline gap-1 py-2 border-t border-b border-white/5">
                          <span className="text-3xl font-extrabold text-white">{s.price}</span>
                          <span className="text-xs text-muted-foreground">{grid.priceSuffix}</span>
                        </div>

                        <ul role="list" className="space-y-3">
                          {s.benefits.map((benefit, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 text-sm text-muted-foreground leading-snug"
                            >
                              <CheckCircle2 className="h-5 w-5 text-secondary shrink-0 mt-0.5" />
                              <span>{benefit}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-8 pt-4">
                        <Link
                          href={`/booking?service=${s.id}`}
                          className={`w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-sm font-bold shadow-lg transition-all duration-300 ${style.btnClass}`}
                        >
                          <span>{grid.actionLabel}</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="py-8 bg-[#0b0b14] border-t border-b border-white/5">
            <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-8 w-8 text-accent shrink-0 animate-bounce" />
                <div>
                  <h4 className="text-sm font-bold text-white">{warning.title}</h4>
                  <p className="text-xs text-muted-foreground">{warning.description}</p>
                </div>
              </div>
              <Link
                href={warning.href || "/assessment"}
                className="rounded-full bg-white/10 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition-all"
              >
                {warning.actionLabel}
              </Link>
            </div>
          </section>
        </div>
      );
    }

    case "steps": {
      const steps = Array.isArray(block.steps) ? block.steps : [];
      return (
        <section key={`steps-${index}`} className="py-16 md:py-24 border-b border-white/5">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 max-w-3xl mx-auto">
              <h2 className="font-heading text-3xl sm:text-4xl font-extrabold text-white">
                {block.title}{" "}
                {block.titleHighlight && (
                  <span className="text-gradient-purple-teal">{block.titleHighlight}</span>
                )}
              </h2>
              {block.description && (
                <p className="text-muted-foreground text-sm sm:text-base">{block.description}</p>
              )}
            </div>

            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4 mt-16">
              {steps.map((step: { step?: string; title?: string; desc?: string }, idx: number) => (
                <div
                  key={`${step.step ?? idx}-${idx}`}
                  className="relative bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col justify-between hover:border-primary/40 transition-all group duration-300"
                >
                  <div>
                    <span className="text-4xl font-extrabold text-primary/30 group-hover:text-primary transition-colors block mb-4">
                      {step.step}
                    </span>
                    <h3 className="font-heading text-lg font-bold text-white mb-2">{step.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                  </div>
                  {idx < steps.length - 1 && (
                    <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 h-6 w-6 text-white/10 hidden lg:block" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    case "faq":
      return <FaqSection key={`faq-${index}`} block={block} />;

    case "finalCta": {
      const actions = Array.isArray(block.actions) ? block.actions : [];
      return (
        <section key={`finalCta-${index}`} className="py-20 md:py-28 relative">
          <div className="absolute inset-0 bg-radial-to-c from-primary/10 via-transparent to-transparent pointer-events-none" />
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-8">
            <h2 className="font-heading text-4xl sm:text-5xl font-extrabold text-white">{block.title}</h2>
            {block.description && (
              <p className="text-lg text-muted-foreground max-w-xl mx-auto">{block.description}</p>
            )}
            {actions.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                {actions.map((action: { href?: string; label?: string; variant?: string }, idx: number) => {
                  const isPrimary = action.variant !== "secondary";
                  return (
                    <Link
                      key={`${action.href ?? idx}-${idx}`}
                      href={action.href || "#"}
                      className={
                        isPrimary
                          ? "w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-violet-600 px-8 py-4 text-base font-bold text-white shadow-lg hover:scale-105 transition-all"
                          : "w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-white/10 px-8 py-4 text-base font-bold text-white bg-white/5 hover:bg-white/10 transition-all hover:scale-105"
                      }
                    >
                      <span>{action.label}</span>
                      {isPrimary && <ArrowRight className="h-5 w-5" />}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      );
    }

    case "featuredAssessment":
      return (
        <section
          key={`featuredAssessment-${index}`}
          className="py-16 md:py-24 border-b border-white/5 bg-[#0b0b14]"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="glass-panel-glow-lime rounded-3xl p-8 sm:p-12 md:flex md:items-center md:justify-between gap-8 max-w-4xl mx-auto border-white/5">
              <div className="space-y-4 max-w-xl">
                {block.badge && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary/10 border border-secondary/30 px-3 py-1 text-xs font-semibold text-secondary">
                    <span>{block.badge}</span>
                  </div>
                )}
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-white">
                  {block.title}
                </h2>
                {block.description && (
                  <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
                    {block.description}
                  </p>
                )}
              </div>
              {block.action?.href && (
                <div className="mt-8 md:mt-0 shrink-0">
                  <Link
                    href={block.action.href}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-8 py-4 text-base font-bold text-black hover:scale-105 transition-all shadow-lg shadow-secondary/10 hover:shadow-secondary/20"
                  >
                    <span>{block.action.label}</span>
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      );

    case "testimonials": {
      const list = Array.isArray(block.list) ? block.list : [];
      return (
        <section key={`testimonials-${index}`} className="py-16 md:py-24 border-b border-white/5">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center space-y-12">
            <div className="space-y-4 max-w-xl mx-auto">
              <h2 className="font-heading text-3xl sm:text-4xl font-extrabold text-white">
                {block.title}{" "}
                {block.titleHighlight && (
                  <span className="text-gradient-purple-teal">{block.titleHighlight}</span>
                )}
              </h2>
              {block.description && (
                <p className="text-muted-foreground text-sm sm:text-base">{block.description}</p>
              )}
            </div>

            <div className="grid gap-6 md:grid-cols-2 max-w-4xl mx-auto text-left">
              {list.map((t: { quote?: string; author?: string; title?: string; avatar?: string }, idx: number) => (
                <div
                  key={`${t.author ?? idx}-${idx}`}
                  className="bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <p className="text-base text-white/95 italic leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                  <div className="flex items-center gap-3 mt-6 pt-4 border-t border-white/5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/20 border border-primary/30 text-xs font-bold text-white">
                      {t.avatar}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">{t.author}</h4>
                      <p className="text-xs text-muted-foreground">{t.title}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    case "values": {
      const list = Array.isArray(block.list) ? block.list : [];
      return (
        <section
          key={`values-${index}`}
          className="py-16 border-t border-b border-white/5 bg-[#0a0a12]"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center space-y-4">
              <h2 className="font-heading text-3xl font-extrabold text-white">
                {block.titlePrefix}{" "}
                {block.titleHighlight && (
                  <span className="text-gradient-lime-teal">{block.titleHighlight}</span>
                )}
              </h2>
              {block.description && (
                <p className="text-muted-foreground max-w-md mx-auto text-sm">{block.description}</p>
              )}
            </div>

            <div className="grid gap-8 md:grid-cols-3">
              {list.map((v: { icon?: string; title?: string; desc?: string }, idx: number) => {
                const Icon = (v.icon && iconMap[v.icon]) || Compass;
                return (
                  <div
                    key={`${v.title ?? idx}-${idx}`}
                    className="bg-white/5 border border-white/5 rounded-2xl p-6 space-y-4"
                  >
                    <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-primary/20 border border-primary/30 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-heading text-lg font-bold text-white">{v.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{v.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      );
    }

    case "profile": {
      const paragraphs = Array.isArray(block.bioParagraphs)
        ? block.bioParagraphs
            .map((item: unknown) => {
              if (typeof item === "string") return item;
              if (item && typeof item === "object" && "text" in item && typeof (item as { text: unknown }).text === "string") {
                return (item as { text: string }).text;
              }
              return "";
            })
            .filter(Boolean)
        : [];
      const imageUrl = resolveImageUrl(block.image);
      const imageAlt =
        block.image && typeof block.image === "object" && typeof block.image.alt === "string"
          ? block.image.alt
          : block.name || "";

      return (
        <section key={`profile-${index}`} className="py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              {imageUrl && (
                <div className="lg:col-span-5 relative flex justify-center">
                  <div className="relative w-full max-w-md aspect-square rounded-3xl overflow-hidden glass-panel p-4">
                    <img
                      src={imageUrl}
                      alt={imageAlt}
                      className="w-full h-full object-cover p-2 rounded-2xl"
                    />
                  </div>
                </div>
              )}

              <div className={imageUrl ? "lg:col-span-7 space-y-6" : "lg:col-span-12 max-w-3xl mx-auto space-y-6"}>
                <div className="space-y-2">
                  {block.badge && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary/10 border border-secondary/30 px-3 py-1 text-xs font-semibold text-secondary">
                      <span>{block.badge}</span>
                    </div>
                  )}
                  <h2 className="font-heading text-3xl font-extrabold text-white">{block.name}</h2>
                  {block.title && (
                    <p className="text-sm text-primary font-bold tracking-wider uppercase">{block.title}</p>
                  )}
                </div>

                {paragraphs.length > 0 && (
                  <div className="text-muted-foreground space-y-4 leading-relaxed">
                    {paragraphs.map((paragraph: string, idx: number) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                  </div>
                )}

                {(block.specialization || block.experience) && (
                  <div className="border-t border-white/5 pt-6 grid grid-cols-2 gap-4">
                    {block.specialization && (
                      <div>
                        <h4 className="text-xs text-muted-foreground uppercase font-bold tracking-wider">
                          Specialization
                        </h4>
                        <p className="text-sm font-semibold text-white mt-1">{block.specialization}</p>
                      </div>
                    )}
                    {block.experience && (
                      <div>
                        <h4 className="text-xs text-muted-foreground uppercase font-bold tracking-wider">
                          Experience
                        </h4>
                        <p className="text-sm font-semibold text-white mt-1">{block.experience}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      );
    }

    default:
      return null;
  }
}

export function PageBlocks({ blocks }: { blocks: PageBlock[] }) {
  return <>{blocks.map((block, index) => renderBlock(block, index))}</>;
}
