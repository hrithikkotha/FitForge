# Architecture Decision Records (ADRs)

This directory contains records of architectural decisions made for FitForge. Each ADR documents:
- **Context:** What problem/question prompted the decision
- **Decision:** What we chose to do
- **Alternatives:** Other options considered and why rejected
- **Consequences:** Trade-offs and implications of the decision

## Purpose

ADRs help us:
1. Remember **why** decisions were made (critical when revisiting code months later)
2. Avoid re-litigating settled debates
3. Onboard new team members faster
4. Identify patterns in decision-making
5. Plan migrations when assumptions change

## Index

| ADR | Title | Status | Date | Key Impact |
|-----|-------|--------|------|-----------|
| [0001](0001-use-mongodb-over-postgresql.md) | Use MongoDB over PostgreSQL | Accepted | 2024-08-14 | Database choice, schema flexibility |
| [0002](0002-jwt-authentication-strategy.md) | JWT Authentication Strategy | Accepted | 2024-08-14 | Auth mechanism, session management |
| [0003](0003-mobile-first-design-strategy.md) | Mobile-First Design Strategy | Accepted | 2024-04-18 | UI/UX approach, responsive design |
| [0004](0004-groq-ai-for-voice-transcription.md) | Groq AI for Voice Transcription | Accepted | 2024-11 | AI provider, cost/performance |

## Status Types

- **Accepted** - Decision is active and implemented
- **Proposed** - Under discussion, not yet implemented
- **Deprecated** - No longer relevant, superseded by newer ADR
- **Superseded** - Replaced by another ADR (link to replacement)

## Writing a New ADR

### When to Create an ADR

Write an ADR for decisions that:
- Affect system architecture (database, auth, state management)
- Have multiple viable alternatives
- Impact future development (harder to change later)
- Cost money (API providers, hosting, services)
- Affect security or compliance
- Require team-wide consistency

**Don't write ADRs for:**
- Routine implementation details (variable names, file organization)
- Obvious choices with no alternatives (e.g., "use git for version control")
- Temporary hacks or experiments

### Template

Create `docs/adr/NNNN-title-in-kebab-case.md`:

```markdown
# ADR NNNN: Title of Decision

**Status:** Proposed | Accepted | Deprecated | Superseded  
**Date:** YYYY-MM-DD  
**Deciders:** Who participated in decision  
**Related:** Relevant files, previous ADRs

---

## Context

What is the issue you're trying to solve?
- Current situation
- Constraints and requirements
- Relevant background

---

## Decision

What did you decide to do?
- Clear statement of the decision
- Key implementation details

---

## Rationale

Why this choice?
- Numbered list of reasons
- Supporting evidence/benchmarks
- Key benefits

---

## Alternatives Considered

### Alternative 1: Name
**Pros:** ...
**Cons:** ...
**Why rejected:** ...

### Alternative 2: Name
**Pros:** ...
**Cons:** ...
**Why rejected:** ...

---

## Consequences

### Positive
- ✅ Benefit 1
- ✅ Benefit 2

### Negative
- ⚠️ Trade-off 1
- ⚠️ Trade-off 2

### Mitigation Strategies
How we address negative consequences

---

## Implementation Notes

Practical details for developers:
- Code patterns to follow
- Configuration changes
- Migration steps (if applicable)

---

## Review Schedule

**Next review:** YYYY-MM  
**Triggers for re-evaluation:**
- Specific conditions that might invalidate decision

---

## References

- Links to relevant documentation
- Benchmarks or studies cited
- Related discussions
```

### Naming Convention

Format: `NNNN-title-in-kebab-case.md`

- `NNNN`: Sequential number, zero-padded (0001, 0002, ...)
- Title: Lowercase, hyphen-separated (not underscores or spaces)

**Examples:**
- ✅ `0005-use-redis-for-caching.md`
- ✅ `0006-implement-rate-limiting.md`
- ❌ `adr_postgresql.md` (wrong format)
- ❌ `5-redis.md` (not zero-padded)

### Process

1. **Draft ADR** - Write as "Proposed" status
2. **Discuss** - Share with team, gather feedback
3. **Decide** - Team reaches consensus
4. **Accept** - Change status to "Accepted", implement
5. **Update Index** - Add row to table above
6. **Review** - Revisit on schedule or when assumptions change

## Reviewing ADRs

### When to Review

Check ADRs during:
- **Onboarding** - New team members read all ADRs
- **Major changes** - Before starting large refactors
- **Performance issues** - Was there a trade-off we made?
- **Security audits** - Review auth/data handling decisions
- **Scheduled reviews** - Each ADR has "Next review" date

### Updating ADRs

ADRs are **not immutable**. Update when:
- Implementation details change (keep decision context intact)
- New information available (add to "References")
- Decision is superseded (change status, link to new ADR)

**What NOT to change:**
- Original decision/rationale (preserve history)
- Date of original decision

**How to supersede:**
```markdown
# ADR 0002: JWT Authentication Strategy

**Status:** Superseded by [ADR 0010](0010-oauth-plus-jwt-hybrid.md)  
**Superseded date:** 2025-06-15  
**Original date:** 2024-08-14

---

## Supersession Note

This ADR is superseded by ADR 0010, which introduces OAuth social login
alongside JWT for traditional email/password auth. The JWT implementation
remains as described below, but is now one of two auth methods.

---

[original ADR content...]
```

## Benefits We've Seen

Since starting ADRs:
- ✅ **Faster onboarding** - New devs understand "why" in 30 minutes
- ✅ **Less debate** - "We already decided this, see ADR 0002"
- ✅ **Better decisions** - Writing forces us to consider alternatives
- ✅ **Easy refactoring** - Know which decisions are foundational vs tactical

## Related Documentation

- **Quick reference:** `CLAUDE.md` (AI assistant guide)
- **Deep dive:** `codebase_walkthrough.md` (full architecture)
- **Implementation:** Code itself (source of truth)
- **Planning:** `docs/*.md` (feature plans, audit reports)

---

**Last updated:** 2024-12-24  
**Next ADR number:** 0005
