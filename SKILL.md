---
name: Dead Code Finder CLI
description: Find unused code in JavaScript/TypeScript projects. Unused exports, unreachable code, orphan files. Free code cleanup tool.
tags: [dead-code, unused, cleanup, javascript, typescript, cli, refactoring]
---

# Dead Code Finder CLI

Find and remove unused code.

**Unused exports. Unreachable code. Orphan files.**

## Quick Start

```bash
npm install -g deadcode-cli
```

```bash
# Scan project
deadcode ./src

# Find unused exports
deadcode ./src --exports

# Find orphan files
deadcode ./src --orphans
```

## What It Finds

### Unused Exports
- Exported functions never imported
- Exported types never used
- Exported constants orphaned

### Unreachable Code
- Code after return/throw
- Unused branches
- Dead conditions

### Orphan Files
- Files not imported anywhere
- Unused test files
- Abandoned modules

## Commands

```bash
# Full scan
deadcode ./src

# Only exports
deadcode ./src --exports

# Only orphans
deadcode ./src --orphans

# Ignore patterns
deadcode ./src --ignore "**/*.test.ts"

# With entry points
deadcode ./src --entry ./src/index.ts

# JSON output
deadcode ./src -o json

# Auto-fix (remove unused)
deadcode ./src --fix --dry-run
```

## Example Output

```
🔍 Dead Code Analysis

Unused Exports (12 found):
  src/utils/format.ts
    • formatDate (line 15)
    • formatCurrency (line 34)
  
  src/components/Button.tsx
    • ButtonVariant (type, line 5)

Orphan Files (3 found):
  • src/deprecated/oldComponent.tsx
  • src/utils/legacyHelpers.ts
  • src/types/unused.d.ts

Total: 15 dead code items
```

## Configuration

```json
// deadcode.config.json
{
  "entry": ["./src/index.ts"],
  "ignore": ["**/*.test.ts", "**/*.stories.tsx"],
  "orphans": true,
  "exports": true
}
```

## When to Use This

- Codebase cleanup
- Refactoring prep
- Bundle size reduction
- Technical debt audit
- Code review

---

**Built by [LXGIC Studios](https://lxgicstudios.com)**

🔗 [GitHub](https://github.com/lxgicstudios/deadcode) · [Twitter](https://x.com/lxgicstudios)
