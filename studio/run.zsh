#!/bin/zsh
cd "${0:A:h}" || exit 1
exec zsh -ic '
  export OPENCODE_API_KEY SARVAM_API_KEY
  if [[ -n "$SARVAM_API_KEY" ]]; then
    if [[ -n "$OPENCODE_API_KEY" && -z "$TUTOR_PROVIDER" ]]; then
      export ANIMATION_PROVIDER=${ANIMATION_PROVIDER:-deepseek}
    fi
    export TUTOR_PROVIDER=${TUTOR_PROVIDER:-sarvam}
    export VASHISTH_LANGUAGES=${VASHISTH_LANGUAGES:-1}
    export VASHISTH_VOICE=${VASHISTH_VOICE:-1}
    export BOOK_PROVIDER=${BOOK_PROVIDER:-sarvam}
  fi
  exec node server.mjs
'
