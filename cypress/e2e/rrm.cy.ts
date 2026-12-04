/**
 * E1-47 – Test automat end-to-end pentru RRM (Cypress).
 *
 * Verifică fluxul de conectare în modul demonstrativ și protecția paginilor.
 * Aplicația trebuie să ruleze pe http://localhost:3000 (npm run dev).
 */
describe('RRM – conectare și protecția paginilor', () => {
  it('afișează pagina de conectare', () => {
    cy.visit('/conectare');
    cy.contains('h1', 'Research Resource Manager').should('be.visible');
    cy.contains('button', 'Continuă cu Google').should('be.visible');
  });

  it('un student se conectează și ajunge la catalogul de săli', () => {
    cy.visit('/conectare');
    cy.contains('button', 'Continuă cu Google').click();
    cy.contains('button', 'Maria Lungu · Student').click();
    cy.url().should('include', '/sali');
    cy.contains('Săli').should('be.visible');
  });

  it('un cont din alt domeniu primește eroare', () => {
    cy.visit('/conectare');
    cy.contains('button', 'Continuă cu Google').click();
    cy.contains('button', 'Ion Popescu · Cont personal').click();
    cy.contains('nu aparține universității').should('be.visible');
  });

  it('o pagină protejată trimite vizitatorul neconectat la conectare', () => {
    cy.visit('/rezervari');
    cy.url().should('include', '/conectare');
  });
});
