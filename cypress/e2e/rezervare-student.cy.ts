/**
 * E1-58 – Test automat end-to-end (Cypress): un student creează și anulează o rezervare.
 *
 * Rulează pe aplicația reală, fără răspunsuri simulate:
 *   - backend: rrm-backend cu DEMO_LOGIN=true și datele de test (python -m app.seed), port 8000
 *   - frontend: npm run dev, http://localhost:3000
 * cy.intercept doar urmărește cererile către API, ca testul să verifice și răspunsurile backend-ului.
 * La final cererea este anulată, deci testul poate fi rulat de oricâte ori.
 */
const resourceName = 'Sala de proiect C305';
const purpose = `Test automat Cypress ${Date.now()}`;

/** Conectare cu contul de test al studentului, pe oricare variantă a paginii de conectare. */
function signInAsStudent() {
  cy.visit('/conectare');
  cy.contains('h1', 'Research Resource Manager').should('be.visible');
  cy.get('body').then(($body) => {
    if ($body.find('button:contains("Student test")').length > 0) {
      // Google Client ID configurat + NEXT_PUBLIC_DEMO_LOGIN=true.
      cy.contains('button', 'Student test').click();
    } else {
      // Mod demonstrativ: alegerea contului Google.
      cy.contains('button', 'Continuă cu Google').click();
      cy.contains('button', 'Maria Lungu · Student').click();
    }
  });
  cy.wait('@signIn').its('response.statusCode').should('eq', 200);
}

describe('E2E – Student: creare și anulare rezervare', () => {
  beforeEach(() => {
    cy.intercept('POST', '**/auth/demo').as('signIn');
    cy.intercept('GET', '**/resources/*/availability*').as('availability');
    cy.intercept('POST', '**/reservations').as('createReservation');
    cy.intercept('POST', '**/reservations/*/cancel').as('cancelReservation');
  });

  it('rezervă un slot liber, îl vede „În așteptare” și apoi îl anulează', () => {
    // 1. Conectare: studentul ajunge în catalogul de săli.
    signInAsStudent();
    cy.location('pathname').should('eq', '/sali');
    cy.contains('h1', 'Săli').should('be.visible');

    // 2. Alege sala din catalog și deschide calendarul ei.
    cy.contains('li', resourceName).within(() => {
      cy.get('a[href^="/resurse/"]').click();
    });
    cy.location('pathname').should('match', /^\/resurse\/\d+$/);
    cy.contains('h1', resourceName).should('be.visible');

    // 3. Săptămâna următoare are sigur sloturi în viitor; alege primul slot liber.
    cy.get('button[aria-label="Săptămâna următoare"]').click();
    cy.wait('@availability');
    cy.get('button[aria-label$=", liber"]:not([disabled])')
      .should('have.length.greaterThan', 0)
      .first()
      .as('slot');
    cy.get('@slot')
      .invoke('attr', 'aria-label')
      .then((label) => {
        // „Marți 15.12, 08:00 – 08:30, liber” → „08:00”
        const startTime = String(label).match(/(\d{2}:\d{2}) –/)![1];
        cy.wrap(startTime).as('startTime');
      });
    cy.get('@slot').click().should('have.attr', 'aria-pressed', 'true');
    cy.contains('button', 'Continuă').should('be.enabled').click();

    // 4. Dialogul „Adaugă rezervare”: scopul rezervării și trimiterea cererii.
    cy.get('dialog[open]').within(() => {
      cy.contains('Adaugă rezervare').should('be.visible');
      cy.get('textarea').type(purpose);
      cy.contains('button', 'Trimite cererea').click();
    });
    cy.wait('@createReservation').then(({request, response}) => {
      expect(response?.statusCode).to.eq(201);
      expect(request.body.purpose).to.eq(purpose);
      expect(response?.body.status).to.eq('PENDING');
    });

    // 5. Confirmarea „Cerere trimisă” și pagina „Rezervările mele”.
    cy.get('dialog[open]').within(() => {
      cy.contains('Cerere trimisă').should('be.visible');
      cy.contains('a', 'Vezi rezervările mele').click();
    });
    cy.location('pathname').should('eq', '/rezervari');
    cy.contains('h1', 'Rezervările mele').should('be.visible');

    cy.get<string>('@startTime').then((startTime) => {
      cy.get('li')
        .filter(`:contains("${resourceName}")`)
        .filter(`:contains("${startTime}")`)
        .filter(':contains("În așteptare")')
        .first()
        .as('row');
    });

    // Detaliile arată scopul scris în formular.
    cy.get('@row').contains('button', 'Detalii').click();
    cy.get('dialog[open]').within(() => {
      cy.contains(purpose).should('be.visible');
      // 6. Anulare din detalii, cu confirmare.
      cy.contains('button', 'Anulează rezervarea').click();
    });
    cy.get('dialog[open]').within(() => {
      cy.contains('Anulezi rezervarea?').should('be.visible');
      cy.contains('button', 'Anulează rezervarea').click();
    });
    cy.wait('@cancelReservation').then(({response}) => {
      expect(response?.statusCode).to.eq(200);
      expect(response?.body.status).to.eq('CANCELLED');
    });

    // 7. Rândul rămâne în listă cu statusul „Anulată”.
    cy.get<string>('@startTime').then((startTime) => {
      cy.get('li')
        .filter(`:contains("${resourceName}")`)
        .filter(`:contains("${startTime}")`)
        .filter(':contains("Anulată")')
        .should('have.length.at.least', 1);
    });
  });

  it('nu permite rezervarea fără conectare', () => {
    cy.visit('/resurse/7');
    cy.location('pathname').should('eq', '/conectare');
  });
});
