# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- `GLOSSARY.md` at the repo root, or
- `GLOSSARY-MAP.md` at the repo root if it exists, pointing to one `GLOSSARY.md` per context.
- `docs/adr/`: read ADRs that touch the area being changed. In multi-context repos, also check `src/<context>/docs/adr/` for context-specific decisions.

If any of these files don't exist, proceed silently. Don't flag their absence or suggest creating them upfront; the domain-modeling skill creates them lazily when terms or decisions are resolved.

## File structure

This is a single-context repo:

- `GLOSSARY.md` at the root
- `docs/adr/` for architecture decisions

## Use the glossary's vocabulary

When output names a domain concept, use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept needed isn't in the glossary, reconsider whether it is a real project term; if it is, note the gap for domain modeling.

## Flag ADR conflicts

If a change contradicts an existing ADR, surface it explicitly rather than silently overriding it.
