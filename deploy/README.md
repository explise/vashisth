# Private judging preview

Use Node 24. The entry point is `node deploy/preview.mjs`. No dependencies or build are required. Keep the repository private until release is approved.

1. Use a fresh random `PREVIEW_PASSWORD` of at least 20 characters in your hosting secret store. The HTTP Basic username is `judge`. Use a separate password for each review and rotate it after access ends.
2. Supply `SARVAM_API_KEY` as a runtime secret. Set `TUTOR_PROVIDER=sarvam`, `ANIMATION_PROVIDER=sarvam`, `BOOK_PROVIDER=sarvam`, `VASHISTH_VOICE=1` and `VASHISTH_LANGUAGES=1`.
3. For local review leave PREVIEW_ORIGIN and PORT unset. The gateway listens on 127.0.0.1 port 18381. The backend reserves loopback port 18382. The gateway does not load your zsh configuration.
4. After release approval, use a managed HTTPS edge with a single isolated Node instance. Set PREVIEW_ORIGIN to the exact HTTPS origin. Expose only the gateway port. Block direct origin access, preserve Host and Origin, rate-limit requests, cap uploads at 3 MB and disable buffering for /ask. Allow streaming responses for at least 120 seconds. Do not log request bodies, authorization or responses. Keep credentials out of public links.
5. Confirm unauthenticated requests receive 401, a foreign POST origin receives 403, and an authenticated browser can see the provider labels, record speech and receive an edit. Verify the provider budget before each review. Scale-to-zero or restarting resets in-memory budgets. Apply account spending limits separately.

This is a protected preview. A publicly accessible demo needs separate access and abuse controls. To roll back, stop the service, remove the hostname and revoke review access.
