# Knowledge Graph Archive

This directory contains archived knowledge graph outputs from graphify. These are **historical snapshots** used for one-time exploration, not live documentation.

## Contents

- `graph.json` - Full graph data (415 nodes, 430 edges, 86 communities)
- `graph.html` - Interactive visualization (open in browser)
- `GRAPH_REPORT.md` - Analysis report with god nodes and surprising connections
- `cost.json` - Token usage tracking (all runs show 0 tokens - AST extraction)

## When to Use

**Use the graph for:**
- Discovering cross-file dependencies you didn't know existed
- Visual exploration of system architecture
- Onboarding deep-dive sessions
- One-time architectural analysis

**Don't use for:**
- Daily AI context (too large - 309KB JSON)
- Understanding specific features (read code + CLAUDE.md instead)
- Tracking recent changes (use git log)

## Last Generated

**Date:** August 7, 2024  
**Files analyzed:** 69 files (~64,099 words)  
**Token cost:** 0 (AST extraction from code)

## Key Insights Extracted

From the graph analysis, the following insights were incorporated into `CLAUDE.md`:

1. **Role-based architecture** - SuperAdminGuard/AdminGuard pattern with distinct layouts
2. **Mobile-first design** - BottomNav component with thumb-zone optimization
3. **API route structure** - RESTful `/api/<resource>` pattern across all routes
4. **Authentication flow** - JWT tokens + OTP verification chain
5. **Guest mode integration** - Lazy-loaded tour system with demo data

## Regenerating the Graph

Only regenerate when:
- Major architectural changes (new services, modules)
- Preparing for large refactoring
- Onboarding senior developers

**Command:**
```bash
/graphify . --mode deep
```

**Expected time:** ~2 minutes (mostly AST extraction, 0 tokens)  
**Output:** Updates this directory

## Migration to Live Documentation

Insights from the graph have been moved to:
- **CLAUDE.md** - Quick reference for AI assistants
- **ADRs** - Architecture decisions with rationale
- **codebase_walkthrough.md** - Detailed flows and diagrams

The graph remains here for reference but is not part of active documentation.

---

**Archive Status:** Frozen snapshot from Aug 2024  
**Next Update:** Only if major architecture changes (not planned)
