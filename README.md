# Corporate Connect

A white-label corporate banking portal, built from the UnBox Design System and the Corporate Banking Figma file.
React, TypeScript, Vite and plain CSS. Sample data only: there is no real bank behind it.

## Run it

```
npm install
npm run dev      # opens with a Demo button: test logins and a jump to every screen
npm test         # sign-in, lockout and one-time code rules
npm run build    # production build, without the Demo button
npm run build:preview  # clickable demo for a static host, in dist-preview/
```

## What is built

| Figma section | Screens | Where |
| --- | --- | --- |
| 01 Sign-in and lockout, 02 OTP and new device | A1–A6, B1–B6 | `src/screens/SignIn.tsx`, `CodeForm.tsx` |
| 03 First sign-in | C1–C6 | `src/screens/FirstSignIn.tsx` |
| 04 Forgot password, 05 Forgot User ID | D1–D5, E1–E3 | `src/screens/Recovery.tsx` |
| 06 Session and login history | F1–F4 | `src/app/`, `src/screens/SessionEnded.tsx` |
| 07 White-label | W1–W3 | `src/brand/` |

Next: Meena's flow (Home, salary file, new payment, payment history, GST challan).

## Live demo

Every push to `main` runs the tests and publishes the demo build to GitHub Pages (`.github/workflows/pages.yml`).

## Where things live

- `src/styles/tokens.css`: Figma variables. A bank's colour is one attribute, `data-brand`.
- `src/auth/rules.ts`: every limit and timer (5 passwords, 3-minute codes, 8-minute idle warning).
- `src/auth/mockBank.ts`: stands in for the bank's API. Replace this file to connect a real one. A real server must enforce all of these rules itself.
- `src/demo/`: the review panel. Not part of the product.

## Before real use

- The set-up QR code, terms PDF, privacy page and security tips are placeholders.

Fonts: Zalando Sans and Zalando Sans Expanded (SIL Open Font License). Icons: Phosphor (MIT). Sign-in photo (`src/assets/sign-in-photo.jpg`): from [Unsplash](https://unsplash.com), under the [Unsplash License](https://unsplash.com/license).
