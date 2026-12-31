#!/usr/bin/env bash
# Stop: typecheck the project before Claude ends its turn, if src/ or e2e/ changed.
# Exit 2 + stderr = Claude keeps working to fix the errors.
set -uo pipefail

input=$(cat)
# Already continuing because of this hook → let it stop, to avoid an endless loop.
[[ "$(jq -r '.stop_hook_active // false' <<<"$input")" == "true" ]] && exit 0

cd "$CLAUDE_PROJECT_DIR" || exit 0
[[ -x node_modules/.bin/tsc ]] || exit 0
[[ -z "$(git status --porcelain -- src e2e 2>/dev/null)" ]] && exit 0

if ! out=$(bun run typecheck 2>&1); then
  echo "Typecheck failed — fix these before finishing:" >&2
  echo "$out" | tail -40 >&2
  exit 2
fi
exit 0
