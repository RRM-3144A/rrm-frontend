/**
 * E1-58 – Conectarea, pe o listă de e-mailuri (cypress/fixtures/conturi.json):
 *  1. prin interfață, cu butoanele de cont de test;
 *  2. fiecare cont din datele de test: rolul corect, pagina de start, meniul și deconectarea;
 *  3. e-mailuri scrise diferit (litere mari, spații) care trebuie acceptate;
 *  4. e-mailuri care trebuie respinse (alt domeniu, cont inexistent, SQL injection).
 * Backend: DEMO_LOGIN=true și datele de test (python -m app.seed).
 */
import conturi from '../fixtures/conturi.json';

const apiUrl = 'http://localhost:8000';
const homeOf = (rol: string) => (rol === 'ADMIN' ? '/admin/cereri' : '/sali');
const menuOf = (rol: string) =>
  rol === 'ADMIN' ? ['Cereri primite', 'Resurse', 'Categorii'] : ['Săli', 'Echipamente', 'Rezervări'];

interface BackendUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
}

interface DemoLoginResponse {
  access_token: string;
  user: BackendUser;
  detail?: string;
}

/** POST /auth/demo without failing the test on 4xx, so the status can be checked. */
function demoLogin(email: string) {
  return cy.request<DemoLoginResponse>({
    method: 'POST',
    url: `${apiUrl}/auth/demo`,
    body: {email},
    failOnStatusCode: false,
  });
}

/** Signs in through the API and opens the app with that session (as the sign-in page does). */
function openAppAs(email: string) {
  demoLogin(email).then(({body}) => {
    const user = {
      id: body.user.id,
      firstName: body.user.first_name,
      lastName: body.user.last_name,
      email: body.user.email,
      role: body.user.role,
    };
    cy.visit('/conectare', {
      onBeforeLoad(win) {
        win.localStorage.setItem('rrm.session', JSON.stringify({token: body.access_token, user}));
      },
    });
  });
}

describe('E2E – Conectare cu o listă de e-mailuri', () => {
  context('prin interfață (butoanele de cont de test)', () => {
    [
      {buton: 'Student test', chooser: 'Maria Lungu · Student', start: '/sali', titlu: 'Săli'},
      {buton: 'Administrator test', chooser: 'Elena Munteanu · Administrator', start: '/admin/cereri', titlu: 'Cereri primite'},
    ].forEach(({buton, chooser, start, titlu}) => {
      it(`„${buton}” → ${start}`, () => {
        cy.intercept('POST', '**/auth/demo').as('signIn');
        cy.visit('/conectare');
        cy.get('body').then(($body) => {
          if ($body.find(`button:contains("${buton}")`).length > 0) {
            cy.contains('button', buton).click();
          } else {
            cy.contains('button', 'Continuă cu Google').click();
            cy.contains('button', chooser).click();
          }
        });
        cy.wait('@signIn').its('response.statusCode').should('eq', 200);
        cy.location('pathname').should('eq', start);
        cy.contains('h1', titlu).should('be.visible');
        cy.window().then((win) => {
          const session = JSON.parse(win.localStorage.getItem('rrm.session')!);
          expect(session.token).to.be.a('string').and.have.length.greaterThan(0);
        });
      });
    });
  });

  context('fiecare cont din datele de test', () => {
    conturi.valide.forEach(({email, nume, rol}) => {
      it(`${email} (${rol}) → ${homeOf(rol)}, meniul corect, deconectare`, () => {
        demoLogin(email).then(({status, body}) => {
          expect(status).to.eq(200);
          expect(body.user.email).to.eq(email);
          expect(`${body.user.first_name} ${body.user.last_name}`).to.eq(nume);
          expect(body.user.role).to.eq(rol);
          // The JWT carries the same role.
          const payload = JSON.parse(atob(body.access_token.split('.')[1]));
          expect(payload.role).to.eq(rol);
          expect(payload.sub).to.eq(String(body.user.id));
        });

        cy.intercept('GET', '**/auth/me').as('me');
        openAppAs(email);
        cy.location('pathname').should('eq', homeOf(rol));
        menuOf(rol).forEach((item) => cy.contains('nav a, aside a', item).should('be.visible'));

        // Students cannot open the admin area; admins can.
        cy.visit('/admin/resurse');
        if (rol === 'ADMIN') {
          cy.contains('Nu ai acces la această pagină').should('not.exist');
        } else {
          cy.contains('h2', 'Nu ai acces la această pagină').should('be.visible');
        }

        // Wait for the profile refresh: signing out while GET /auth/me is still running
        // saves the session again (race in fetchCurrentUser, reported separately).
        cy.wait(['@me', '@me']); // one per page visit
        cy.contains('Deconectare').click();
        cy.location('pathname').should('eq', '/conectare');
        cy.window().its('localStorage').invoke('getItem', 'rrm.session').should('be.null');
      });
    });
  });

  context('e-mailuri scrise diferit, acceptate', () => {
    conturi.normalizate.forEach(({descriere, email, userEmail}) => {
      it(`${descriere}: „${email}” → ${userEmail}`, () => {
        demoLogin(email).then(({status, body}) => {
          expect(status).to.eq(200);
          expect(body.user.email).to.eq(userEmail);
        });
      });
    });
  });

  context('e-mailuri respinse', () => {
    conturi.respinse.forEach(({descriere, email, status, mesaj}) => {
      it(`${descriere}: „${email}” → ${status}`, () => {
        demoLogin(email).then((response) => {
          expect(response.status).to.eq(status);
          expect(response.body.detail).to.contain(mesaj);
          expect(response.body).not.to.have.property('access_token');
        });
      });
    });

    it('fără câmpul email → 422', () => {
      cy.request({method: 'POST', url: `${apiUrl}/auth/demo`, body: {}, failOnStatusCode: false})
        .its('status')
        .should('eq', 422);
    });

    conturi.tipGresit.forEach(({descriere, email}) => {
      it(`email de tip greșit (${descriere}) → 422`, () => {
        cy.request({method: 'POST', url: `${apiUrl}/auth/demo`, body: {email}, failOnStatusCode: false})
          .its('status')
          .should('eq', 422);
      });
    });

    it('cu sesiune falsă în browser, aplicația trimite la /conectare', () => {
      cy.visit('/conectare', {
        onBeforeLoad(win) {
          win.localStorage.setItem(
            'rrm.session',
            JSON.stringify({
              token: 'token.fals.semnatura',
              user: {id: 1, firstName: 'Elena', lastName: 'Munteanu', email: 'elena.munteanu@student.usv.ro', role: 'ADMIN'},
            }),
          );
        },
      });
      cy.visit('/admin/cereri');
      cy.location('pathname').should('eq', '/conectare');
      cy.window().its('localStorage').invoke('getItem', 'rrm.session').should('be.null');
    });
  });

  /**
   * Same addresses, but on the sign-in page, so you can watch them: the "Student test" button is
   * clicked and the e-mail sent to the backend is replaced with the one from the list. The address
   * being tested is shown in a banner at the top of the page.
   */
  context('pe pagina de conectare (vizibil în browser)', () => {
    const showBanner = (text: string, color: string) =>
      cy.document().then((doc) => {
        doc.getElementById('cy-email-banner')?.remove();
        const banner = doc.createElement('div');
        banner.id = 'cy-email-banner';
        banner.textContent = text;
        banner.setAttribute(
          'style',
          `position:fixed;top:0;left:0;right:0;z-index:99999;padding:10px 16px;font:600 15px monospace;` +
            `color:#fff;background:${color};white-space:pre;overflow:hidden;text-overflow:ellipsis`,
        );
        doc.body.appendChild(banner);
      });

    function tryOnSignInPage(email: string) {
      cy.intercept('POST', '**/auth/demo', (req) => {
        req.body = {email};
      }).as('signIn');
      cy.visit('/conectare');
      cy.contains('h1', 'Research Resource Manager').should('be.visible');
      showBanner(`Test: ${JSON.stringify(email)}`, '#0e3a44');
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Student test")').length > 0) {
          cy.contains('button', 'Student test').click();
        } else {
          cy.contains('button', 'Continuă cu Google').click();
          cy.contains('button', 'Maria Lungu · Student').click();
        }
      });
    }

    [...conturi.valide.map(({email}) => ({email, userEmail: email})), ...conturi.normalizate].forEach(
      ({email, userEmail}) => {
        it(`acceptat: ${JSON.stringify(email)}`, () => {
          tryOnSignInPage(email);
          cy.wait('@signIn').its('response.statusCode').should('eq', 200);
          cy.location('pathname').should('match', /^\/(sali|admin\/cereri)$/);
          cy.window().then((win) => {
            const session = JSON.parse(win.localStorage.getItem('rrm.session')!);
            expect(session.user.email).to.eq(userEmail);
          });
          showBanner(`✔ acceptat: ${userEmail}`, '#23604a');
        });
      },
    );

    conturi.respinse.forEach(({descriere, email}) => {
      it(`respins (${descriere}): ${JSON.stringify(email)}`, () => {
        tryOnSignInPage(email);
        cy.wait('@signIn').its('response.statusCode').should('eq', 401);
        cy.location('pathname').should('eq', '/conectare');
        cy.get('[role="alert"]').should('contain', 'nu aparține universității');
        cy.window().its('localStorage').invoke('getItem', 'rrm.session').should('be.null');
        showBanner(`✖ respins: ${JSON.stringify(email)}`, '#952535');
      });
    });
  });

    it.only('E1-78: Deconectare cât timp GET /auth/me e în curs nu restaurează sesiunea', () => {
    const email = conturi.valide[0].email;
    demoLogin(email).then(({body}) => {
      cy.intercept('GET', '**/auth/me', (req) => {
        req.reply({
          delay: 1500,
          statusCode: 200,
          body: body.user,
        });
      }).as('meSlow');

      openAppAs(email);
      cy.contains('Deconectare').should('be.visible').click();
      cy.location('pathname').should('eq', '/conectare');
      cy.wait('@meSlow');
      cy.location('pathname').should('eq', '/conectare');
      cy.window().its('localStorage').invoke('getItem', 'rrm.session').should('be.null');
    });
  });
});
