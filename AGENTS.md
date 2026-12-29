# Working in this repository

## Reporting work: the same four-part shape every time

Every reply that reports finished work uses the same four sections, in this order, with these
headings. Predictability matters more than prose: the reader should be able to jump straight to
the part they want without reading the rest.

1. **Commit** — the short id and its subject, first line of the reply, on its own. Never buried
   mid-sentence or in a paragraph of explanation. If several commits went up, the last one first,
   and say whether `main` now matches it.
2. **What changed** — one line per change, in plain language: what someone using the app now
   sees or can do. No file names, function names, class names, CSS properties, selectors or diff
   excerpts unless the user asked about the code itself.
3. **Checks** — one line per check, pass or fail, and nothing else. No command output, no test
   counts unless one failed.
4. **Open** — only what is genuinely unresolved: unverified behaviour, an uncommitted file, a
   decision waiting on the user. Write `None.` when there is nothing.

### Keep out of the body

- The reasoning that led to the change. The user wants the outcome, not the trail.
- Mechanics that are invisible on screen: state variables, event handlers, layout properties,
  regressions you considered and rejected.
- Recaps of what was already reported in earlier turns.

If a detail matters, put it after the four sections under its own short note, or leave it out and
mention it only if asked. Length is not a virtue: a report over a screenful has not been edited.

### When there is no commit

Answering a question or looking something up still uses **Checks** and **Open**, and drops the
other two. Say plainly that nothing changed.

## Closing out: ranked suggestion chips

The chips are the last block of that same report — they come after **Open**, never inside or
before it, and never instead of it. They inherit the report's rules: plain language, one line
each, no file names or implementation detail, nothing the reader would have to decode.

Every piece of work ends with chips — the next things worth doing, ordered by importance. This is
the default for every turn, not something to wait to be asked for.

1. **Order by importance.** Largest user-visible payoff first: how many screens and sources a
   change touches, how visible the defect is, and whether it blocks something else. A cheap fix
   that removes a broken-looking page outranks an expensive one nobody will notice.
2. **Name the one to choose.** Exactly one chip is the recommended next step, with a sentence on
   what it fixes, who notices, and why it can wait no longer.
3. **Mark the rest optional.** Each optional chip gets one line: what it buys and why it is safe
   to leave.
4. **Be concrete.** A chip is an action that could be handed straight back ("drop datelines from
   feed bodies"), not a theme ("improve the reader").
5. **Keep it short.** One recommended chip plus two or three optional ones is usually right; a
   longer list means the options have not been judged.
6. **Say when there is nothing left.** If a turn made no substantive change — a question answered,
   an investigation that found nothing, a check that passed with no edits — say so plainly in
   **Open**, and leave out ranked chips rather than inventing them to fill the space.

Each chip carries its reason. A ranking without a why is not a recommendation.

### The standing chip

Every chip set ends with the same chip, after the ranked ones:

- run `/ask-matt` — the router picks the flow that fits your situation.

It is a pointer for the reader, not work this repository is waiting on, so it is never
ranked and never takes the recommended slot. Rule 6's silence covers the ranked chips only:
a turn with nothing to recommend still ends with this line. Where the client offers no such
command, the same line is asked for in words.

### Worked example

A finished report is just these blocks, in this order, with nothing added around them:

```
**Commit:** `a1b2c3d` — fix: stop the reader's footer clipping on phones

**What changed**
- The footer buttons hold one line on a narrow phone.
- The closing note no longer runs under the home bar.

**Checks**
- Pass — typecheck, tests, build.

**Open**
- Nothing committed yet; not looked at on a real phone.

**Next**
- **Commit the footer fix** — it's finished and uncommitted, so it could be lost in the next pull.
- *Optional:* test at 320px — cheap, but 360 is the narrowest common phone.
- run `/ask-matt` — the router picks the flow that fits your situation.
```

A quiet turn — nothing changed, so no ranked chips, but the standing line stays:

```
**Checks**
- Pass — read the retry settings; the cap is three tries, not five.

**Open**
- Nothing changed; the answer is the whole outcome.

**Next**
- run `/ask-matt` — the router picks the flow that fits your situation.
```


## New feature work: route before coding

Before writing code for any new feature or non-trivial change, route through the Matt
Pocock Skills router `ask-matt`. It is checked in at `.claude/skills/ask-matt/SKILL.md`,
so a Claude Code session opened in this repository has `/ask-matt` with nothing to
install. Upstream sets `disable-model-invocation: true` on it: the agent cannot run the
router itself, so the reader types `/ask-matt`, or the agent reads that SKILL.md
directly. Follow the flow it recommends before starting implementation. This replaces
recalling individual skills from memory; a trivial fix or a question needs no routing.

The router names skills; it does not install them. The main flow is checked in under
`.claude/skills/` — `grill-with-docs`, `to-spec`, `to-tickets`, `implement`, plus the
`grilling` primitive, `tdd`, `code-review` and `setup-matt-pocock-skills`. Routes beyond
those (prototyping, triage, wayfinding, PRs, retros) may point at a skill this repository
does not have. Say which step is missing rather than paraphrasing a skill that is not
present. If the router cannot be read at
all, do not skip it silently: continue on the repository's own conventions and name the
gap in **Open** ("work not routed") in the reply that reports the work. Unrouted work is
never presented as routed.

When the client has no slash menu of its own, a skill is reached by reading it. Freebuff's
`/` lists only its built-in commands, so `/grill-with-docs` in a request means: open
`.claude/skills/grill-with-docs/SKILL.md` and follow it. The same holds for every skill
named in this section, in any client that does not surface the checked-in skills as
commands. Never report a skill as unavailable just because a slash menu does not list it.



## Keep implementations lean

For implementation work, take the first option that fully solves the request:

1. Skip features, options, and flexibility that nobody asked for; first check whether the work needs to exist.
2. Reuse a helper, component, service, or pattern already in this codebase.
3. Prefer a standard-library or platform feature, unless this project already has its own solution.
4. Use an installed dependency before adding one; never add a dependency for a few lines.
5. If it can be one clear line, use that; otherwise write the minimum code that works.

Keep the change complete: update affected callers, tests, and fixtures. Never cut validation at trust boundaries, error handling that prevents data loss, security, accessibility, or anything the user asked for.



## Agent skills

### Issue tracker

Issues and specs for this repo live in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: use the root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.
