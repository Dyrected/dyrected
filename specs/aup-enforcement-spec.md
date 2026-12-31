# AUP Enforcement — Platform Spec

## Overview

When a user violates the acceptable use policy, a Dyrected team member needs to: record the violation, take an action (warn / suspend / terminate), notify the user, and optionally track the appeal. This spec covers what the admin dashboard must support, the account state machine, the data model, the email templates, and the automated enforcement hooks.

---

## Account states

An account moves through these states. Only one state is active at a time.

```
active → warned → suspended → terminated
              ↑_______↓            ↑
              (can go back        (final)
               to active)
```

| State | User can log in | Sites live | Can export | Billing continues |
|---|---|---|---|---|
| `active` | Yes | Yes | Yes | Yes |
| `warned` | Yes | Yes | Yes | Yes |
| `suspended` | No | No | Yes (read-only export API) | No (paused) |
| `terminated` | No | No | No (30-day window already passed) | No |

A `warned` account that fixes the violation returns to `active`. A `suspended` account that appeals successfully returns to `active`. `terminated` is final.

---

## Admin actions (dashboard UI)

Each action is available from the account detail screen in the Dyrected admin. The screen shows: account info, current state, violation history, and an action panel.

### Actions and what they trigger

| Action | Available in states | What it does |
|---|---|---|
| **Issue warning** | `active` | Sets state to `warned`, logs violation, sends Warning email, sets resolution deadline |
| **Extend deadline** | `warned` | Moves the resolution deadline, logs note |
| **Resolve warning** | `warned` | Returns state to `active`, logs resolution, sends Resolved email |
| **Suspend account** | `active`, `warned` | Sets state to `suspended`, logs reason, sends Suspension email, disables login and site delivery |
| **Reinstate account** | `suspended` | Returns state to `active`, logs reason, sends Reinstatement email, re-enables login and delivery |
| **Terminate account** | `active`, `warned`, `suspended` | Sets state to `terminated`, logs reason, sends Termination email, schedules data deletion after 30 days |
| **Add internal note** | Any | Logs a note visible only to the team; no email sent |
| **Mark appeal received** | `suspended`, `terminated` | Logs that an appeal is in progress; no state change |

### Warning issue form fields
- Violation type (dropdown — see violation types below)
- Description of the specific breach (free text, shown in the email)
- Evidence URL or screenshot (optional, internal only)
- Resolution deadline (date picker, default: 7 days from now)
- Confirm: send warning email (checkbox, default: on)

### Suspension form fields
- Reason (dropdown or free text)
- Immediate vs. scheduled (date/time picker; default: immediate)
- Internal notes
- Confirm: send suspension email (checkbox, default: on)

---

## Violation types (dropdown values)

Used for categorisation and email copy selection.

- `prohibited_content` — illegal, harmful, or infringing content
- `spam` — unsolicited messages via forms, webhooks, or notifications
- `scraping` — unauthorised data harvesting
- `resource_abuse` — circumventing plan limits (fake accounts, trial cycling)
- `security_violation` — probing or attacking systems
- `ip_infringement` — DMCA / copyright claim
- `account_sharing` — sharing credentials or seats
- `payment_fraud` — chargebacks, stolen cards
- `impersonation` — false identity or brand
- `other` — free-text description required

---

## Data model

### `violations` collection (new, no draft workflow)

| Field | Type | Notes |
|---|---|---|
| `account` | relationship → accounts | The account this applies to |
| `type` | select | From violation types above |
| `state` | select | `warning_issued`, `warning_resolved`, `suspended`, `reinstated`, `terminated`, `note` |
| `description` | textarea | Shown in emails to the user |
| `internalNote` | textarea | Never shown to the user |
| `evidenceUrl` | url | Optional; internal only |
| `deadline` | date | For `warning_issued` only |
| `actionTakenBy` | text | Team member email |
| `createdAt` | date | Auto |

### Account model additions

Add to the existing account / workspace model:

| Field | Type | Notes |
|---|---|---|
| `enforcementState` | select | `active`, `warned`, `suspended`, `terminated`; default `active` |
| `suspendedAt` | date | Set on suspension |
| `terminatedAt` | date | Set on termination; triggers 30-day deletion job |
| `deletionScheduledAt` | date | Set 30 days after `terminatedAt` |

---

## Automated enforcement hooks

These run without manual action. Each can be overridden by a manual action.

### Payment failure → automatic suspension
Trigger: payment has been failing for 7 days (Paystack webhook).
Action: set state to `suspended`, log `payment_fraud` or `payment_failure` violation record, send Suspension (payment) email.
Override: a successful payment reinstates automatically.

### Trial abuse detection
Trigger: same email domain has created more than 3 workspaces in 30 days.
Action: flag for review (creates a `note` violation record, sends internal Slack/email to team). No automatic suspension — requires manual review.

### Resource limit breach
Trigger: workspace exceeds plan limits for 3 consecutive billing periods.
Action: flag for review (note record). No automatic suspension. This is a sales opportunity, not an enforcement action by default.

### DMCA takedown
Trigger: manual (team member receives DMCA email and acts).
Action: use the **Suspend account** action with type `ip_infringement`. The 10-day counter-notice window starts.

### Termination → data deletion
Trigger: `terminatedAt` is set.
Scheduled job: 30 days after `terminatedAt`, permanently delete all project data, media, and function logs for the workspace. Retain invoices for the period required by tax law. Log deletion completion.

---

## Email templates

All emails are sent from the account notification system (SeaMailer / Resend). Each has a plain-text fallback.

### Warning email
**Subject:** Action required: your Dyrected account
**Body outline:**
> We have found a potential violation of our [acceptable use policy](/acceptable-use) in your account.
>
> **What we found:** {description}
>
> **What you need to do:** Review and remove or fix the content or activity described above by {deadline}.
>
> If you believe this is a mistake, reply to this email within 14 days.
>
> If we do not hear from you or the issue is not resolved by {deadline}, we may suspend your account.

### Suspension email
**Subject:** Your Dyrected account has been suspended
**Body outline:**
> Your Dyrected account has been suspended.
>
> **Reason:** {description}
>
> Your sites are offline and you cannot log in. You can still export your content by [requesting an export]({exportLink}) within 30 days.
>
> If you believe this is a mistake, reply to this email within 14 days with your explanation.

### Suspension email (payment failure variant)
**Subject:** Your Dyrected account has been suspended — payment failed
**Body outline:**
> We have been unable to collect payment for your account for the past 7 days.
>
> Your account has been suspended. To restore access, [update your billing details]({billingLink}).
>
> Your content is safe and will not be deleted.

### Reinstatement email
**Subject:** Your Dyrected account has been reinstated
**Body outline:**
> Your account is active again. You can [log in]({loginLink}) now.
>
> If you have any questions, reply to this email.

### Termination email
**Subject:** Your Dyrected account has been closed
**Body outline:**
> Your Dyrected account has been permanently closed.
>
> **Reason:** {description}
>
> You have 30 days to [export your content]({exportLink}) before it is deleted. After {deletionDate}, all data will be permanently removed.
>
> If you believe this is a mistake, reply to this email within 14 days.

### Warning resolved email
**Subject:** Your Dyrected account is fully active
**Body outline:**
> The issue on your account has been resolved and no further action is needed. Thank you for addressing it promptly.

---

## Export during suspension / termination

A suspended or terminated account holder must be able to export without logging in to the admin. Options:

1. **Email-authenticated export link** — the suspension / termination email includes a signed, time-limited URL (valid 30 days) that lets the user download a ZIP of their project content without a full session.
2. The export covers: all project content and media; no function logs, no billing records.
3. After the 30-day window the link expires and data is deleted.

---

## Appeals flow

1. User replies to any enforcement email or emails dyrectedcms@gmail.com.
2. Team member opens the account in admin, clicks **Mark appeal received** → logs a note.
3. Team member reviews the evidence and violation record.
4. If appeal succeeds: **Reinstate account** or **Resolve warning**.
5. If appeal fails: **Add internal note** explaining the decision; reply to the user manually.
6. Target response time: 10 business days (as stated in the AUP).

No separate appeals queue in v1 — email is sufficient at current scale.

---

## Admin screen layout (enforcement panel)

On the account detail screen, add an **Enforcement** tab alongside the existing account fields.

```
[ Account info ] [ Projects ] [ Billing ] [ Enforcement ]

Enforcement tab
───────────────────────────────────────────────────────
Current state:  ● Active                    [Take action ▾]

Violation history
─────────────────────────────────────────────────────────────────────
Date         Type               State              Taken by
2026-12-31   resource_abuse     warning_issued     admin@...
2026-11-15   spam               warning_resolved   admin@...
─────────────────────────────────────────────────────────────────────
                                                    [Add internal note]
```

**Take action** dropdown shows only the actions valid for the current state (see table above).

---

## Open questions before building

1. Should the export link be generated by the backend on suspension, or on demand when the user clicks the link in the email?
2. Does the violations collection need to be in the main project or a separate admin-only project?
3. Is the 30-day data deletion window the same for free and paid accounts, or should paid accounts get longer?
4. Do we want to surface the enforcement state in the Cloud dashboard so the user can see their current status and history?
5. Should resource-limit flags go into the violations collection, or stay as a separate monitoring tool?
