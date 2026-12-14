/**
 * Helpers shared by the RRM end-to-end tests (imported by the specs, not a Cypress support file).
 * The tests run against the real backend (DEMO_LOGIN=true, seed data) and `npm run dev`.
 */

const accounts = {
  student: {email: 'maria.lungu@student.usv.ro', testButton: 'Student test', chooser: 'Maria Lungu · Student'},
  admin: {email: 'elena.munteanu@student.usv.ro', testButton: 'Administrator test', chooser: 'Elena Munteanu · Administrator'},
};

/** Signs in through the sign-in page once per role; later tests reuse the saved session. */
export function signInAs(role: keyof typeof accounts): void {
  const account = accounts[role];
  cy.session(role, () => {
    cy.intercept('POST', '**/auth/demo').as('signIn');
    cy.visit('/conectare');
    cy.contains('h1', 'Research Resource Manager').should('be.visible');
    cy.get('body').then(($body) => {
      if ($body.find(`button:contains("${account.testButton}")`).length > 0) {
        cy.contains('button', account.testButton).click();
      } else {
        cy.contains('button', 'Continuă cu Google').click();
        cy.contains('button', account.chooser).click();
      }
    });
    cy.wait('@signIn').its('response.statusCode').should('eq', 200);
    cy.location('pathname').should('not.eq', '/conectare');
  });
}

/** "08:30" + 30 min × n → "10:00" */
export function addSlots(time: string, slots: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + slots * 30;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * On a resource page: goes to next week and selects `slots` consecutive free slots on the first
 * day that has them. Yields {start, end} as "HH:MM".
 */
export function selectFreeSlots(slots: number): Cypress.Chainable<{start: string; end: string}> {
  cy.intercept('GET', '**/resources/*/availability*').as('availability');
  cy.get('button[aria-label="Săptămâna următoare"]').click();
  cy.wait('@availability');
  return cy.get('button[aria-label$=", liber"]:not([disabled])').then(($free) => {
    const free = new Set($free.toArray().map((el) => el.getAttribute('aria-label')!));
    // Label: "Marți 15.12, 08:00 – 08:30, liber"
    for (const label of free) {
      const [, day, start] = label.match(/^(.+), (\d{2}:\d{2}) –/)!;
      const run = Array.from({length: slots}, (_, i) => {
        const from = addSlots(start, i);
        return `${day}, ${from} – ${addSlots(from, 1)}, liber`;
      });
      if (run.every((l) => free.has(l))) {
        cy.get(`button[aria-label="${run[0]}"]`).click();
        if (slots > 1) {
          cy.get(`button[aria-label="${run[slots - 1]}"]`).click();
        }
        return cy.wrap({start, end: addSlots(start, slots)});
      }
    }
    throw new Error(`Nu există ${slots} sloturi libere consecutive în săptămâna următoare.`);
  });
}
