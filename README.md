# CallSaar

Use Node 24 and npm. Install with `npm ci`. Copy `.env.example` to `.env.local` and set GEMINI_API_KEY for live notes. Keep the key server-side. Run `npm run dev` or `npm run build` followed by `npm start`. Restart after changing environment variables.

The synthetic Hinglish sample plays locally with prepared notes. To test a live summary with a key configured, upload public/sample.wav instead. Confirm that the result includes Friday at 3 PM, ₹50,000, Priya sending invitations today and Rohit sharing the guest list by Thursday.

## Recording

Use desktop Chrome on localhost or HTTPS. Obtain consent, share the WhatsApp tab with tab audio enabled, allow microphone access and check both meters. Wear headphones to reduce echo. Stop manually or end sharing. Hang-up detection is outside this version. Listen to the mixed recording before generating notes. Download before refreshing or closing the tab.

The app sends audio only on Generate notes or Retry. The server forwards inline audio to Gemini. The 14 MB limit leaves room for base64 encoding. Recording stops near the limit. Check hosting request limits and timeouts before deployment. This local demo has no authentication or rate limiting. Protect the route before making it public.

## Verification

- `npm test` checks the provider request and response validation with a mocked Gemini endpoint.
- Run `node smoke.mjs` against a local production server on port 3000 with no API key configured and Chrome installed. It exercises sample playback, editing, clipboard, upload, failure and retry, then uses generated audio tones to verify both inputs after each stop path. Screenshots go under .next.
- For a live check, record a short consensual call. Confirm playback includes both voices and compare the generated notes with the call. The automated checks simulate sharing and do not exercise the native picker or live Gemini service.
