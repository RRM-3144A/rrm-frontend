# Test automat end-to-end (Cypress) – E1-47

Un test automat pentru frontend-ul RRM, scris cu Cypress. Verifică fluxul de
conectare în modul demonstrativ și protecția paginilor.

## Instalare (o singură dată)

În folderul `rrm-frontend`:

```powershell
npm install -D cypress
```

Copiază apoi `cypress.config.ts` în rădăcina proiectului și folderul `cypress/`
lângă el. În `package.json`, la "scripts", adaugă:

```json
"cypress": "cypress open",
"test:e2e": "cypress run"
```

## Rulare

1. Pornește aplicația într-un terminal:
   ```powershell
   npm run dev
   ```
2. În alt terminal, rulează testele:
   - cu interfață (recomandat la demo): `npm run cypress`
     apoi alege **E2E Testing**, un browser, și fișierul `rrm.cy.ts`;
   - direct în terminal: `npm run test:e2e`

## Ce verifică

1. Pagina de conectare se afișează corect.
2. Un student se conectează (mod demo) și ajunge la catalogul de săli.
3. Un cont din alt domeniu decât @student.usv.ro primește o eroare.
4. O pagină protejată trimite vizitatorul neconectat la pagina de conectare.
