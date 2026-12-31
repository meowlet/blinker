#!/usr/bin/env bash
# PreToolUse(Edit|Write|MultiEdit): refuse to edit a migration under supabase/migrations/ that is already committed.
# A migration that is not committed yet stays editable.
# Exit 2 + stderr = the edit is blocked and the reason is fed back to Claude.
set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty')
[[ -n "$file" ]] || exit 0

root=${CLAUDE_PROJECT_DIR:-$PWD}
[[ "$file" == /* ]] || file="$root/$file"
rel=$(realpath -m --relative-to="$root" "$file" 2>/dev/null) || rel=${file#"$root"/}
[[ "$rel" == supabase/migrations/* ]] || exit 0

if git -C "$root" cat-file -e "HEAD:$rel" 2>/dev/null; then
  echo "Blocked: $rel is a committed migration. Never edit it — add a new one with \`bun run db:new <name>\`." >&2
  exit 2
fi
exit 0
