/**
 * E1-58 – Catalogul de resurse: căutare (date din cypress/fixtures/cautari.json),
 * filtrare după categorie și resursa aflată în mentenanță.
 */
import cautari from '../fixtures/cautari.json';
import {signInAs} from '../support/helpers';

describe('E2E – Catalog: căutare, categorii, mentenanță', () => {
  beforeEach(() => {
    signInAs('student');
  });

  cautari.forEach(({page, query, expected}) => {
    it(`caută „${query}” în ${page} → ${expected.length ? expected.join(', ') : 'niciun rezultat'}`, () => {
      cy.visit(page);
      cy.get('ul li').should('have.length.greaterThan', 0);
      cy.get('input[aria-label="Caută"]').type(query);
      if (expected.length === 0) {
        cy.contains('Nicio resursă nu corespunde căutării.').should('be.visible');
        return;
      }
      cy.get('main ul > li').should('have.length', expected.length);
      expected.forEach((name) => cy.contains('main ul > li', name).should('be.visible'));
    });
  });

  [
    {category: 'Microscoape', expected: ['Microscop Zeiss Axio']},
    {category: 'Imprimante 3D', expected: ['Formlabs Form 3', 'Prusa MK4']},
    {category: 'Echipamente de laborator', expected: ['Osciloscop Rigol', 'Stație de lipit Weller']},
  ].forEach(({category, expected}) => {
    it(`filtrul „${category}” arată ${expected.length} resurse`, () => {
      cy.visit('/echipamente');
      cy.get('select[aria-label="Categorie"]').select(category);
      cy.get('main ul > li').should('have.length', expected.length);
      expected.forEach((name) => cy.contains('main ul > li', name).should('be.visible'));
    });
  });

  it('Formlabs Form 3 apare „În mentenanță” și nu are sloturi de rezervat', () => {
    cy.visit('/echipamente');
    cy.contains('main ul > li', 'Formlabs Form 3').should('contain', 'În mentenanță');
    cy.contains('main ul > li', 'Formlabs Form 3').find('a[href^="/resurse/"]').click();
    cy.contains('h1', 'Formlabs Form 3').should('be.visible');
    cy.contains('În mentenanță').should('be.visible');
    cy.get('button[aria-label="Săptămâna următoare"]').click();
    cy.get('button[aria-label$=", liber"]:not([disabled])').should('have.length', 0);
    cy.contains('button', 'Continuă').should('be.disabled');
  });
});
