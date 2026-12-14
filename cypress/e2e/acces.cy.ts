/**
 * E1-58 – Protecția paginilor: ce vede un vizitator neconectat și ce vede un student
 * pe paginile de administrare (o listă de rute = date de test).
 */
import {signInAs} from '../support/helpers';

const studentPages = ['/sali', '/echipamente', '/rezervari', '/lista-asteptare', '/profil', '/resurse/7'];
const adminPages = [
  '/admin/cereri',
  '/admin/resurse',
  '/admin/categorii',
  '/admin/calendar',
  '/admin/program',
  '/admin/utilizare',
];

describe('E2E – Protecția paginilor', () => {
  context('vizitator neconectat', () => {
    [...studentPages, ...adminPages].forEach((path) => {
      it(`${path} → /conectare`, () => {
        cy.clearLocalStorage();
        cy.visit(path);
        cy.location('pathname').should('eq', '/conectare');
      });
    });
  });

  context('student conectat', () => {
    beforeEach(() => signInAs('student'));

    adminPages.forEach((path) => {
      it(`${path} → „Nu ai acces la această pagină”`, () => {
        cy.visit(path);
        cy.contains('h2', 'Nu ai acces la această pagină').should('be.visible');
        cy.contains('a', 'Înapoi la catalog').should('have.attr', 'href', '/sali');
      });
    });
  });

  context('administrator conectat', () => {
    beforeEach(() => signInAs('admin'));

    adminPages.forEach((path) => {
      it(`${path} se deschide pentru administrator`, () => {
        cy.visit(path);
        cy.location('pathname').should('eq', path);
        cy.contains('Nu ai acces la această pagină').should('not.exist');
      });
    });
  });
});
