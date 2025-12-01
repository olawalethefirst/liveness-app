# Liveness Native WebView Client

Native half of a two-part AWS Liveness demo. This Expo/React Native app embeds a host React WebView (companion repo linked in the README there) to drive the liveness capture UI. Backend calls are stubbed; the focus here is the native shell, permissions, and message passing to the WebView.

## Features
- Loads a remote WebView host and forwards camera access for liveness capture.
- Starts a liveness session via a stubbed API and injects the `sessionId` into the WebView URL.
- Listens for WebView postMessage events and routes to a result screen on completion.
- Simple result view showing the returned `Confidence` score.

## Prerequisites
- Node.js and npm
- Expo CLI (`npm i -g expo`), or run via `npx expo start`

## Setup
1. Install dependencies: `npm install`
2. Create a `.env` file in the project root:
   ```env
   EXPO_PUBLIC_LIVENESS_WEB_URL="https://your-webview-host.example.com"
   EXPO_PUBLIC_LIVENESS_API_BASE="https://your-api.example.com"
   ```
   The WebView URL should point to the companion host app; the backend URL can remain a stub for the demo.
3. Start the app: `npm run start` (or `npm run ios` / `npm run android` / `npm run web`).

## Stubbed backend contract
The app assumes a minimal API (stubbed by default):
- `POST {EXPO_PUBLIC_LIVENESS_API_BASE}/create-session`
  - Expected response: `{ success: boolean, message: string, data: { sessionId: string, message: string, success: boolean, region: string, pid: string } | null }`
  - On success, the `sessionId` is appended to the WebView URL as a query param.
- `POST {EXPO_PUBLIC_LIVENESS_API_BASE}/session-result`
  - Body: `{ sessionId: string }`
  - Expected response: `{ success: boolean, message: string, data: any }`
  - The result screen reads `data.Confidence` and displays it.

Replace these endpoints with your real service when wiring to production.

## Message flow with the WebView
- App sends the `sessionId` to the WebView via the URL query.
- WebView emits events via `postMessage`:
  - `LIVENESS_ANALYSIS_COMPLETE` → native app fetches the result and navigates to `/result`.
  - `NO_SESSION_ID_ERROR` → native app re-creates a session.
  - `LIVENESS_ERROR` → native app surfaces the error.
- On successful validation, native posts `LIVENESS_CONFIRMED` back to the WebView along with the result payload.

## Permissions
The app requests camera (and microphone on iOS) access for liveness capture. Prompts are defined in `app.json` under `ios.infoPlist` and the Expo Camera plugin configuration.

## Companion WebView host
This repo only contains the native shell. The WebView host (second half of the demo) lives in a separate repo; add its link to the README when available.
