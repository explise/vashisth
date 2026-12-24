#!/bin/zsh
set -eu
cd "${0:A:h}/.."
name=${1:-}
[[ "$name" =~ '^[a-z][a-z0-9_-]*$' && -f lab/briefs/$name.md ]] || { print -u2 'Choose an existing brief ID'; exit 2; }
: "${OPENCODE_API_KEY:?Set OPENCODE_API_KEY in your zsh environment}"
export OPENCODE_API_KEY
umask 077
mkdir -p lab/proposals
worker_prompt="Standalone pure ES module for Vashisth. No tools, no reading files, no edits, no imports in model, no UI, network, globals or third-party dependencies. Reject malformed inputs by throwing; avoid mutation. $(cat lab/briefs/$name.md)
Verification by coordinator: node --test lab/tests/$name.test.mjs. Return proposed unified diff from /dev/null with correct line counts and a short explanation only. Do not modify files."
proposal=$(mktemp lab/proposals/$name.XXXXXXXX)
(
 worker_data="$(mktemp -d)" || exit 1
 trap 'rm -rf -- "$worker_data"' EXIT
 XDG_DATA_HOME="$worker_data" timeout 240s opencode run --standalone --agent plan \
    --model opencode-go/deepseek-v4.1-flash "$worker_prompt"
) > "$proposal"
[[ -s "$proposal" ]] || exit 1
print -r -- "$proposal"
