#!/usr/bin/env bash
# PostToolUse(Edit|Write|MultiEdit): format the edited file, then lint it if it is TypeScript.
# Exit 2 + stderr = remaining lint errors are fed back to Claude to fix.
set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty')
[[ -n "$file" && -f "$file" ]] || exit 0
[[ "$file" =~ \.(ts|tsx|js|mjs|json|css)$ ]] || exit 0
[[ "$file" == */node_modules/* || "$file" == */.next/* ]] && exit 0

cd "$CLAUDE_PROJECT_DIR" || exit 0
bin=node_modules/.bin   # local binaries only — never let a hook download packages

[[ -x $bin/prettier ]] && $bin/prettier --write --log-level warn "$file" >/dev/null 2>&1

[[ "$file" =~ \.tsx?$ && -x $bin/oxlint ]] || exit 0
if ! out=$($bin/oxlint --type-aware --fix "$file" 2>&1); then
  echo "oxlint still reports errors in $file:" >&2
  echo "$out" | tail -40 >&2
  exit 2
fi
exit 0
