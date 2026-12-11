# RRM Frontend

Next.js (TypeScript) frontend for the Research Resource Manager.
Design: Figma file "WIREFRAME" (pages UTILIZATOR and ADMIN); the colours and text
styles are in `src/app/globals.css`.

## Run locally

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
npm run dev
```

App: http://localhost:3000 (opens the sign-in page, `/conectare`). Until the API
client is connected (E1-41), "Continuă cu Google" opens a demo account chooser: a
student, an administrator and a personal Gmail account (shows the domain error).
The sign-in page also calls `GET /health` on the backend
(`NEXT_PUBLIC_API_URL`, default http://localhost:8000) and shows at the bottom whether it answers.
Start the backend first (see `rrm-backend`); its CORS settings already allow
http://localhost:3000.

## Checks

```bash
npm run lint        # ESLint (Next.js + Google TypeScript naming rules)
npm run typecheck   # TypeScript
npm run build
```

## Conventions

- TypeScript, Google TypeScript style guide: `camelCase` for variables and functions,
  `PascalCase` for React components and types, named exports for components.
- Styles: CSS Modules next to each component, design tokens as CSS variables.
- Layout: `src/app/` (pages), `src/components/` (shared components), `src/lib/` (API client, config).

## Teste end-to-end (Cypress)

Pornește backend-ul (`DEMO_LOGIN=true`, date de test din `python -m app.seed`) și `npm run dev`, apoi:

```bash
npm run cypress     # interfața Cypress (pentru demonstrație)
npm run test:e2e    # rulare în consolă
```

`cypress/e2e/rezervare-student.cy.ts` (E1-58): studentul se conectează, rezervă un slot liber
la „Sala de proiect C305”, vede cererea „În așteptare” în „Rezervările mele” și o anulează.

Alte teste (date de test în `cypress/fixtures/`):
- `rezervari-multiple.cy.ts`: rezervare + anulare pe 5 resurse (1–4 sloturi, cu/fără echipă) și limita de durată
- `catalog.cy.ts`: căutare, filtru pe categorii, resursa în mentenanță
- `acces.cy.ts`: protecția paginilor pentru vizitator, student și administrator
- `logare.cy.ts` (`fixtures/conturi.json`): conectare pentru toate conturile de test, e-mailuri normalizate și e-mailuri respinse (alt domeniu, cont inexistent, SQL injection)
