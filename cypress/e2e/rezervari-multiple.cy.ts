/**
 * E1-58 – Rezervări pe mai multe resurse (test condus de date: cypress/fixtures/rezervari.json).
 * Pentru fiecare resursă: alege N sloturi libere consecutive, trimite cererea, verifică
 * „Rezervările mele” și anulează cererea (testul lasă baza de date cum a găsit-o).
 */
import rezervari from '../fixtures/rezervari.json';
import {selectFreeSlots, signInAs} from '../support/helpers';

const slotLabel = (n: number) => (n === 1 ? '1 slot' : `${n} sloturi`);

describe('E2E – Rezervări pe mai multe resurse (date din fixture)', () => {
  beforeEach(() => {
    signInAs('student');
    cy.intercept('POST', '**/reservations').as('create');
    cy.intercept('POST', '**/reservations/*/cancel').as('cancel');
  });

  rezervari.forEach((data) => {
    it(`${data.resource}: ${slotLabel(data.slots)}, ${data.team === 'team' ? 'cu echipa' : 'individual'}`, () => {
      const purpose = `${data.purpose} [cypress ${Date.now()}]`;

      cy.visit(data.catalog);
      cy.contains('li', data.resource).find('a[href^="/resurse/"]').click();
      cy.contains('h1', data.resource).should('be.visible');

      selectFreeSlots(data.slots).then(({start, end}) => {
        cy.contains('button', 'Continuă').click();

        cy.get('dialog[open]').within(() => {
          cy.contains('Adaugă rezervare').should('be.visible');
          cy.get('input[readonly]').eq(1).should('have.value', `${start} – ${end} · ${slotLabel(data.slots)}`);
          if (data.team === 'none') {
            cy.get('select').select('Individual (fără echipă)');
          }
          if (data.maxTeams > 1) {
            cy.contains(`maximum ${data.maxTeams} echipe simultan`).should('be.visible');
          }
          cy.get('textarea').type(purpose);
          cy.contains('button', 'Trimite cererea').click();
        });

        cy.wait('@create').then(({request, response}) => {
          expect(response?.statusCode).to.eq(201);
          expect(response?.body.status).to.eq('PENDING');
          expect(request.body.purpose).to.eq(purpose);
          if (data.team === 'none') {
            expect(request.body.team_id).to.eq(null);
          } else {
            expect(request.body.team_id).to.be.a('number');
          }
          const minutes = (Date.parse(request.body.end_at) - Date.parse(request.body.start_at)) / 60000;
          expect(minutes).to.eq(data.slots * 30);
        });

        cy.get('dialog[open]').contains('a', 'Vezi rezervările mele').click();
        cy.location('pathname').should('eq', '/rezervari');

        cy.get('li')
          .filter(`:contains("${data.resource}")`)
          .filter(`:contains("${start}")`)
          .filter(':contains("În așteptare")')
          .first()
          .contains('button', 'Anulează')
          .click();
        cy.get('dialog[open]').contains('button', 'Anulează rezervarea').click();
        cy.wait('@cancel').its('response.body.status').should('eq', 'CANCELLED');

        cy.get('li')
          .filter(`:contains("${data.resource}")`)
          .filter(`:contains("${start}")`)
          .filter(':contains("Anulată")')
          .should('have.length.at.least', 1);
      });
    });
  });

  it('Microscop Zeiss Axio: nu se pot selecta mai mult de 4 sloturi (durata maximă 2 ore)', () => {
    cy.visit('/echipamente');
    cy.contains('li', 'Microscop Zeiss Axio').find('a[href^="/resurse/"]').click();
    // 5 sloturi > 120 min: al doilea click începe o selecție nouă, de un singur slot.
    selectFreeSlots(5).then(({start}) => {
      cy.get('button[aria-pressed="true"]').should('have.length', 1);
      cy.get('button[aria-pressed="true"]').invoke('attr', 'aria-label').should('not.contain', `${start} –`);
    });
  });
});
