/**
 * E1-47 – Test automat end-to-end pentru RRM (Cypress).
 *
 * Verifică fluxul principal: pagina de conectare, protecția paginilor și
 * conectarea unui student prin contul de test.
 *
 * Cerințe pentru rulare:
 *  - Frontend-ul pornit pe http://localhost:3000 (npm run dev).
 *  - Pentru testul de conectare: backend-ul pornit, cu DEMO_LOGIN=true,
 *    pentru că butonul "Student test" trimite o cerere la POST /auth/demo.
 */
describe('RRM – flux principal (end-to-end)', () => {
  it('afișează pagina de conectare', () => {
    cy.visit('/conectare');
    cy.contains('Research Resource Manager').should('be.visible');
    cy.contains('button', 'Student test').should('be.visible');
  });

  it('o pagină protejată trimite vizitatorul neconectat la conectare', () => {
    cy.visit('/rezervari');
    cy.url().should('include', '/conectare');
  });

  it('un student se conectează și ajunge la catalogul de săli', () => {
    // Necesită backend-ul pornit (POST /auth/demo).
    cy.visit('/conectare');
    cy.contains('button', 'Student test').click();
    cy.url().should('include', '/sali');
    cy.contains('Săli').should('be.visible');
  });
});