# CallSaar

Use Node 24 and npm. Install with `npm ci`. Copy `.env.example` to `.env.local` and set GEMINI_API_KEY for live notes. Keep the key server-side. Run `npm run dev` or `npm run build` followed by `npm start`. Restart after changing environment variables.

The synthetic Hinglish sample plays locally with prepared notes. To test a live summary with a key configured, upload public/sample.wav instead. Confirm that the result includes Friday at 3 PM, ₹50,000, Priya sending invitations today and Rohit sharing the guest list by Thursday.

## Accounts and storage

Click Create account and choose a username and a password of 12–256 characters. Usernames are case-insensitive. Keep the password safe. Email recovery is unavailable. Sessions expire after 30 days. Account → Sign out signs out all CallSaar tabs in this browser. Finish recordings before signing out.

Pause, Stop, hang-up and file upload save audio to disk automatically. Wait for Saved on this computer before closing the tab. Resume continues the same recording. The next pause or stop replaces the previous saved file. Audio since the last save lives in browser memory until you pause or stop. Generated notes save automatically and edits save on Done. The built-in sample stays in the tab. The library supports playback, downloads and permanent deletion. There is no daily or monthly recording count limit or automatic expiry. Available disk space and browser resources constrain storage and long calls.

The default data directory is .callsaar in the project root. It contains the SQLite account and library database and the audio files. To move it, stop the app, move the whole folder and set CALLSAAR_DATA_DIR to the persistent destination outside public. Stop the server before backing up the whole folder. Restrict filesystem access to the server account. Audio files are not encrypted by the app. Protect the disk and backups. Never commit the folder.

This configuration is for a trusted local machine. Before public hosting, use HTTPS, durable storage with backups and capacity monitoring, registration controls and request throttling. Ephemeral hosting can lose the database and audio.

## Finding calls and following up

- Open **Library** with Ctrl+K or Cmd+K. Search filenames, saved notes and spoken phrases across your account. A timed result cues the player to the first matching line. Press Play to listen. Search uses literal text matching.
- Open a recording and choose **Write notes locally** to add a headline, summary and action items without Gemini. Select **Done** to save. The sample is temporary.
- Open **Library → Commitments** to check off action items from your saved notes. Confirm the date yourself. **Add to calendar** downloads an ICS file for a 9 AM local event with an alarm 15 minutes before it starts. Import it into your calendar. Exported reminders are independent of later changes in CallSaar. Changing the task wording, owner or original due date creates a new tracking entry.
- Choose **Draft WhatsApp follow-up** below your notes. Professional, Friendly and Brief use local templates. Review or edit the message before copying it. **Open WhatsApp** passes the text to WhatsApp in a link. You choose the recipient and send it there.

## Full transcripts and local files

New audio files are saved under `.callsaar/recordings/@username-id/`. Each filename contains a UTC timestamp, a unique suffix and a playable extension. This is the disk of the computer running the Next.js server. Keep this installation running locally for recordings to stay on your PC. Deleting a library entry removes its audio from disk. Moving or renaming a file manually breaks playback. Older .audio files remain readable.

After each save, local Whisper transcribes the entire recording in five-minute batches. Open the recording to search the transcript and click a line for playback at up to 3x speed. For older excerpts or misheard speech, choose Detect language, Hinglish (Roman), Hindi or English and click **Transcribe again**. A successful retry replaces the transcript. Hinglish uses an English decoder with a mixed-language prompt and can still mishear words. Library shows an excerpt for each new recording. Check the automatic text against playback, especially for names and mixed languages. This step works without Gemini. To set up offline transcription on another machine, run these commands in PowerShell from the project root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
New-Item -ItemType Directory -Force .models\base
foreach ($file in 'config.json','tokenizer.json','vocabulary.txt','model.bin') {
  Invoke-WebRequest -Uri "https://huggingface.co/Systran/faster-whisper-base/resolve/main/$file" -OutFile ".models\base\$file"
}
.\.venv\Scripts\python.exe -I -X utf8 server/transcribe.py public/sample.wav
```

The runtime uses local model files only. The Python environment, model and private audio are excluded from Git. If the worker fails, use Retry transcription from the saved recording.

## Recording

Use desktop Chrome on localhost or HTTPS. Obtain consent and click Share & record. Choose Chrome Tab and the tab where the call is playing. Enable Share tab audio and allow microphone access. Recording starts immediately unless you select Check audio before starting. That option waits for you to click Start recording. The recorder shows encoded bytes, elapsed time and separate mic and tab levels. Float over call keeps these indicators and controls visible while you switch tabs in supported Chrome versions. A quiet meter can mean silence. If someone is speaking and the meter stays quiet, check the microphone or share the correct call tab again. Wear headphones to reduce echo. Stop manually or end sharing. Use the extension below for automatic hang-up detection. Listen to the mixed recording before generating notes. Wait for save confirmation before closing the tab.

Only Generate notes or Retry sends audio to Gemini. The 14 MB summary limit leaves room for base64 encoding. Larger audio can still be recorded, saved, played and downloaded.

## WhatsApp Desktop on Windows

Click **WhatsApp Desktop** in CallSaar on localhost to open the recorder for your signed-in account. You can also run **Record Windows Audio.cmd** separately. This opens an idle recorder with no browser picker. Select the exact playback device used by WhatsApp and your microphone. After everyone agrees, click Record. Check each meter while that person speaks. The recorder hears all playback on that output and your microphone, even if the meeting is muted. Wear headphones to reduce echo. Stop explicitly when the call ends.

Sign in to CallSaar on the same computer. For standalone launches, when only one account has an active session, the recorder shows it automatically. If several accounts are signed in, use **Account → Link recorder to @username** on the website. This selection expires with that browser session. Check the destination on the recorder before starting. It stays fixed for the duration of the recording, even if the website switches accounts. With no destination, the recorder asks before saving a local-only call.

**Stop and save** finalizes the WAV in `.callsaar/desktop-inbox`. The recorder links that same file to the chosen account and starts local Whisper transcription. No manual upload or duplicate copy is needed. The latest Windows recording appears on the home screen and in Library, with a short preview of the full transcript. If transcription fails, open the recording and use Retry transcription. Deleting the library entry also deletes the local WAV. Protect the data directory on shared PCs. If you customize CALLSAAR_DATA_DIR, set the same absolute path in the environment of the recorder and the website. Both use the same local SQLite database, and the recorder needs Node on PATH.

Use **Website tab** for WhatsApp Web or another meeting in Chrome. If Windows launch fails, choose **Try browser system audio** and select Entire Screen with system audio sharing enabled. This captures Windows playback plus your microphone and saves only audio. If the browser lacks this option, use the standalone recorder. The Chrome extension detects browser calls only.

Run `.\.venv\Scripts\python.exe server/windows_recorder_test.py` to check the mixer without opening sound devices. Run `node desktop-test.mjs` against the separate port 3010 preview, or set CALLSAAR_TEST_URL to a running build. The browser test uses synthetic devices and mocked storage.

## Automatic call detection in desktop Chrome

1. Start CallSaar at http://127.0.0.1:3000. Keep the server available while using the extension.
2. Open chrome://extensions, enable Developer mode, click Load unpacked and select this project's extension folder. Pin CallSaar. Reload existing meeting tabs and the app.
3. On WhatsApp Web, Google Meet, Teams or Zoom, watch for a call prompt. Click the CallSaar toolbar icon in the meeting tab or use Alt+Shift+S. You can also do this before pickup. On other HTTPS meeting sites the toolbar click enables a check for compatible call and microphone controls on that page.
4. After everyone agrees, arm that call and allow microphone access. This routes tab audio through CallSaar and activates the microphone. Muting the meeting does not mute the recorder. Recording begins on detection or immediately for an active call. Arming expires after ten minutes of waiting. Only one meeting can be paired at a time.
5. Check for the recording indicator. Stop from either tab or let hang-up detection finalize the clip. Review the audio in CallSaar. Generating notes is always manual.

Detection checks page controls locally. It uses a changing call timer on WhatsApp to avoid recording while ringing. Hidden controls, localization, site changes, embedded frames and separate call windows can cause missed or incorrect detection. Select the actual call tab. Use the Windows recorder above for desktop calls. The extension cannot monitor phone calls. Use manual recording as a fallback. After changing extension files, reload the extension and refresh the tabs.

## Verification

Set CALLSAAR_DATA_DIR to a temporary directory before starting a separate server for tests. Browser and account tests create accounts and sample files. Run `node account-test.mjs` to verify access controls, session revocation, large uploads and range playback.

- `npm test` checks the provider request and response validation with a mocked Gemini endpoint.
- Run `node smoke.mjs` against a local production server on port 3000 with no API key configured and Chrome installed. It exercises sample playback, editing, clipboard, upload, failure and retry, then uses generated audio tones to verify both inputs after each stop path. Screenshots go under .next.
- For a live check, record a short consensual call. Confirm playback includes both voices and compare the generated notes with the call. The automated checks simulate sharing and do not exercise the native picker or live Gemini service.

- Run `node extension-test.mjs` against the local server with a recent Playwright Chromium installed or set TEST_CHROMIUM to its executable. This uses an isolated profile, simulated websites and a fake microphone.
- Run `node tab-test.mjs` to test native Chrome tab capture using an isolated synthetic meeting tab and a simulated microphone. This checks the silence warning, recovery and both tones in playback.

- After a production build, run `node windows-link-test.mjs` to check Windows account selection, automatic transcript display, playback and account isolation using an isolated synthetic recording on port 3022.
