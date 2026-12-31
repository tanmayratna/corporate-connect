# Corporate Connect

A white-label corporate banking portal, built from the UnBox Design System and the Corporate Banking Figma file.
React, TypeScript, Vite and plain CSS. Sample data only: there is no real bank behind it.

## Run it

```
npm install
npm run dev      # opens with a Demo button: test logins and a jump to every screen
npm test         # sign-in rules, salary file checks and approval rules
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
| New sidebar, header, search and notifications | N1–N2 | `src/app/AppShell.tsx`, `GlobalSearch.tsx`, `Notifications.tsx` |
| Home, for makers, checkers and directors | H1, R1–R5, S1, S5 | `src/app/Home.tsx` |
| 01 Maker: salary files | A–D | `src/maker/Files.tsx` |
| 01 Maker: payments and payment history | E–I, P | `src/maker/NewPayment.tsx`, `Payments.tsx`, `SubmitModal.tsx` |
| 01 Maker: tax challans | J | `src/maker/Tax.tsx` |
| 01 Maker: beneficiaries | K | `src/maker/Beneficiaries.tsx` |
| 02 Approver: queue, bulk approval, history | Q, B | `src/approver/Queue.tsx` |
| 02 Approver: details, AI hint, reject, send back | D, F, J, R, E | `src/approver/Detail.tsx` |
| 02 Approver: soft token and DSC | S | `src/approver/SignFlow.tsx` |
| 03 Treasury: home, cash position, shortfall, one-off sweep | S, C | `src/treasury/` |
| 04 Admin: home, users, add a user, pending changes | R4, A–C | `src/admin/` |
| 04 Admin: approval rules, groups, user page | D–F | `src/admin/Rules.tsx`, `Groups.tsx`, `UserPage.tsx` |
| 04 Admin: roles, account access, security settings, who can do what | G, H | `src/admin/Roles.tsx`, `Access.tsx`, `Security.tsx`, `WhoCan.tsx` |
| Audit log and downloads | L | `src/admin/Audit.tsx`, `audit.ts` |

Not built yet: Accounts, Collections, Trade finance, Cash credit, Reports and Settings. In the admin pages, Add rule, New group and changing a person's limits aren't designed yet, and one-time payees and approval reminders can be switched but have no maker screens behind them.

## Try a whole journey

Open **Demo**, choose **Continue as Meena**, and send a payment (any transaction password and any 6-digit code).
Then **Continue as Arjun**, approve it (any 6-digit code), and use **Run the bank's next batch** to see it paid. Everything stays in memory until you reload.

To sign in by hand, only the User ID matters: `MEENA.P` maker, `ARJUN.M` checker, `RAKESH.S` and `VIKRAM.S` directors, `PRIYA.N` treasury (first sign-in), `KIRAN.D` admin, `ANIL.K` auditor (read-only). People Kiran adds can sign in once Mr. Sharma approves them. The older `RSHARMA`, `VSHAH` and `PRIYA.S` still work.
Turn on **Check passwords and codes** in the Demo panel to try the wrong-password, wrong-code and lockout screens. The production build always checks them.

The sample bank always starts at 2:41 pm on 31 December 2026, so due dates match the designs.

## Live demo

Every push to `main` runs the tests and publishes the demo build to GitHub Pages (`.github/workflows/pages.yml`).

## Where things live

- `src/styles/tokens.css`: Figma variables. A bank's colour is one attribute, `data-brand`.
- `src/auth/rules.ts`: every limit and timer (5 passwords, 3-minute codes, 8-minute idle warning).
- `src/auth/mockBank.ts`: stands in for the bank's API. Replace this file to connect a real one. A real server must enforce all of these rules itself.
- `src/treasury/cash.ts`: balances, shortfalls and ways to cover them.
- `src/work/matrix.ts`: who approves what, by amount.
- `src/work/salary.ts`: reads and checks CSV and XLSX salary files.
- `src/work/store.ts`: stands in for the payments API. A real server must do every check here again.
- `src/demo/`: the review panel. Not part of the product.

## Before real use

- DSC signing is a stand-in: no real certificate or signing app is used.
- The set-up QR code, terms PDF, privacy page and security tips are placeholders.

Fonts: Zalando Sans and Zalando Sans Expanded (SIL Open Font License). Icons: Phosphor (MIT). Sign-in photo (`src/assets/sign-in-photo.jpg`): from [Unsplash](https://unsplash.com), under the [Unsplash License](https://unsplash.com/license).
