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
});
