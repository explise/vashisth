#!/bin/zsh
cd "${0:A:h}" || exit 1
exec zsh -ic 'export OPENCODE_API_KEY; exec node server.mjs'
