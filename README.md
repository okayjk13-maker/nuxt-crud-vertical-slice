# nuxt-crud-vertical-slice

An agent skill **plus a runnable template** for building enterprise CRUD in Nuxt 4 + Nuxt UI — one resource, end to end, without the production bugs AI-generated CRUD usually ships with.

Generic Vue/Nuxt best-practice skills already exist and are good. This one is narrower and deeper: the **vertical slice** every admin panel repeats — schema → Nitro API → data table → form — as a single cross-library workflow. The failures it prevents are slice-shaped, not syntax-shaped:

- Validation defined once in the form and again on the server, drifting apart
- Table state (page / filters / sort) kept in component refs, so refresh resets it and links share nothing
- "Permissions" that only hide buttons while the API accepts anyone
- Queries by bare `id` with no tenant scoping (IDOR)
- Forms that discard edits on navigation or on a failed save
- Optimistic updates with no rollback
- Server field errors flattened into a generic toast

## What's in this repo

| Path | What |
| --- | --- |
| [`skills/nuxt-crud-vertical-slice/SKILL.md`](skills/nuxt-crud-vertical-slice/SKILL.md) | The agent skill: conventions, rules, and a self-review checklist |
| [`template/`](template/) | A runnable Nuxt 4 + Nuxt UI app implementing the slice for a `products` resource |
| `.claude-plugin/`, `.cursor-plugin/` | Plugin manifests for Claude Code and Cursor |

## Quick start: run the template

```bash
cd template
npm install
npm run dev        # http://localhost:3000 → redirects to /admin/products
npm test           # vitest: schema + handler-logic tests
npm run build      # production build
```

No database or auth setup needed: the template ships an in-memory data layer (57 seeded products, plus rows from another tenant that must never leak) and a demo role switcher in the header:

- **Admin** — read + write
- **Viewer** — read only; write actions hidden *and* rejected by the API with 403
- **Guest** — no access; the API returns 401

Things to try in the first two minutes:

1. Filter/sort/search, then copy the URL into a new tab — the exact table reproduces.
2. Edit a product, change the SKU to an existing one (`SKU-1000`), save — the server's 409 renders on the SKU field, your input intact.
3. Make an edit and click away — the dirty guard asks before discarding.
4. Archive a product as Admin, then switch to Viewer and try the API directly — the server, not the button, is the boundary.

To adapt it: rename `products` to your resource, swap `template/server/utils/store.ts` for your ORM, and replace the demo session in `template/server/utils/session.ts` with your real auth. The slice structure stays identical across resources — consistency is the point.

## Install the skill

### Via skills.sh (recommended)

```bash
npx skills add okayjk13-maker/nuxt-crud-vertical-slice
```

This installs the skill into your agent's skills directory (Claude Code, Cursor, Codex, and other agents supported by skills.sh). It activates automatically when you ask for admin CRUD, data tables, or Nuxt UI forms; invoke it explicitly by name if your agent supports that.

### As a Claude Code / Cursor plugin

This repo is also a plugin: `.claude-plugin/marketplace.json` + `plugin.json` for Claude Code (`/plugin marketplace add okayjk13-maker/nuxt-crud-vertical-slice`, then `/plugin install nuxt-crud-vertical-slice@nuxt-crud-vertical-slice`), and `.cursor-plugin/plugin.json` for Cursor.

### Manual

```bash
mkdir -p .claude/skills/nuxt-crud-vertical-slice
cp skills/nuxt-crud-vertical-slice/SKILL.md .claude/skills/nuxt-crud-vertical-slice/
```

The skill is plain Markdown with YAML frontmatter — for agents without a skills directory, point their rules/instructions at `SKILL.md` or paste it into your project instructions (`AGENTS.md`, `.cursor/rules/`, etc.).

## What the skill covers

- **One shared schema** (`shared/schemas/`) driving the form, the Nitro handlers, and the tests — entity, write payload, and list-query schemas, with enum-allowlisted sort/filter fields
- **Nitro handlers** in a fixed order: validate → authorize → tenant-scope → act, with 400/403/404/409 semantics the form can consume
- **URL-synced table state**: pagination, search, filters, and sort in query params; filter changes reset the page; debounced search; loading/error/empty as three distinct renders
- **Forms**: Nuxt UI `UForm` bound to the shared schema, dirty-checking with navigation guard, server errors mapped back to fields, double-submit protection
- **Optimistic updates** with snapshot/rollback, delete confirmation, list refresh discipline
- **Permission guards** at both layers — route middleware for UX, server checks for security
- **Tests** for the slice: schema, auth, cross-tenant access, list behavior
- A **self-review checklist** of the slice-level mistakes to catch before shipping

## Requirements

Nuxt 4, Nuxt UI, Zod (or Valibot — same shape), TypeScript. The template pins Nuxt 4.7.1 / Nuxt UI 4.13.3 / Zod 4.6.7. The skill instructs the agent to check your `package.json` for actual versions before using version-gated component props, and to match your existing conventions where they demonstrably differ.

## Full pack (in preparation)

This free release covers **one resource slice**, as skill + runnable template. A full pack is in preparation for teams building whole admin systems, adding:

- **Multi-resource template pack** — the same slice pattern extended across related resources: relations and foreign-key pickers, bulk actions, import/export, audit trails, soft delete, role/permission matrices
- **Design rules** — layout, spacing, and component-composition constraints for Nuxt UI admin screens, written as agent-executable rules
- **An MCP server** so agents can query slice templates and rules on demand instead of loading everything into context

No pricing or launch date is promised yet. If you'd use this, say so — it directly decides whether the full pack gets built:

- ⭐ Star this repo
- 📋 **Waitlist**: [open a full-pack interest issue](https://github.com/okayjk13-maker/nuxt-crud-vertical-slice/issues/new?template=full-pack-interest.md) — that issue list is the waitlist for now
- 💬 Open an issue with the `full-pack-interest` label and tell us what your admin stack looks like (resources, auth, ORM) — [start here](https://github.com/okayjk13-maker/nuxt-crud-vertical-slice/issues/new?template=full-pack-interest.md)

Feedback and corrections on the free skill/template are equally welcome via issues — especially real examples of AI-generated CRUD bugs this should have caught.

## License

MIT. Use it in commercial projects, fork it, adapt it to your team's conventions.
