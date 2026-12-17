/**
 * E1-56 – Test automat end-to-end pentru RRM (Cypress).
 *
 * Verifică protecția panoului de administrare și fluxul de gestionare/aprobare
 * a cererilor primite în /admin/cereri.
 * Aplicația trebuie să ruleze pe http://localhost:3000 (npm run dev).
 */
describe('E2E - Administrare: Cereri primite (/admin/cereri)', () => {
  const adminUser = {
    id: 1,
    email: 'elena.munteanu@student.usv.ro',
    first_name: 'Elena',
    last_name: 'Munteanu',
    role: 'ADMIN',
    team: null,
  };

  const studentUser = {
    id: 5,
    email: 'maria.lungu@student.usv.ro',
    first_name: 'Maria',
    last_name: 'Lungu',
    role: 'STUDENT',
    team: { id: 1, name: 'Echipa 1' },
  };

  const sampleResource = {
    id: 10,
    name: 'Laborator Robotică C304',
    description: 'Brațe robotice și stații de control',
    status: 'ACTIVE',
    max_concurrent_teams: 2,
    location: 'Corp C, et. 3',
    floor: 3,
    seats: 12,
    equipment: 'KUKA, senzori LiDAR',
    model: null,
    max_duration_min: 180,
    requires_training: false,
    category_id: 1,
    category: { name: 'Laboratoare' },
    admins: [
      {
        id: 1,
        first_name: 'Elena',
        last_name: 'Munteanu',
        email: 'elena.munteanu@student.usv.ro',
      },
    ],
    schedules: [],
  };

  function setupApiMocks() {
    let currentStatus: 'PENDING' | 'APPROVED' = 'PENDING';

    const buildReservation = () => ({
      id: 101,
      user_id: studentUser.id,
      resource_id: sampleResource.id,
      team_id: 1,
      start_at: '2026-12-15T10:00:00Z',
      end_at: '2026-12-15T12:00:00Z',
      purpose: 'Testare senzori pentru proiectul de cercetare',
      status: currentStatus,
      rejection_reason: null,
      needs_review: false,
      decided_by: currentStatus === 'APPROVED' ? adminUser.id : null,
      decided_at: currentStatus === 'APPROVED' ? '2026-12-11T10:00:00Z' : null,
      created_at: '2026-12-10T09:00:00Z',
    });

    cy.intercept('GET', '**/health', { statusCode: 200, body: { status: 'ok' } });

    cy.intercept('POST', '**/auth/demo', (req) => {
      const isAdmin = req.body?.email === adminUser.email;
      req.reply({
        statusCode: 200,
        body: {
          access_token: isAdmin ? 'demo-jwt-admin' : 'demo-jwt-student',
          user: isAdmin ? adminUser : studentUser,
        },
      });
    }).as('demoLogin');

    cy.intercept('GET', '**/auth/me', (req) => {
      const auth = String(req.headers.authorization ?? '');
      req.reply({
        statusCode: 200,
        body: auth.includes('admin') ? adminUser : studentUser,
      });
    });

    cy.intercept('GET', '**/resources*', {
      statusCode: 200,
      body: [sampleResource],
    });

    cy.intercept('GET', '**/users', {
      statusCode: 200,
      body: [adminUser, studentUser],
    });

    cy.intercept('GET', '**/teams', {
      statusCode: 200,
      body: [{ id: 1, name: 'Echipa 1' }],
    });

    cy.intercept('GET', '**/reservations/pending', (req) => {
      req.reply({
        statusCode: 200,
        body:
          currentStatus === 'PENDING'
            ? [
                {
                  ...buildReservation(),
                  user: studentUser,
                  resource: {
                    id: sampleResource.id,
                    name: sampleResource.name,
                    location: sampleResource.location,
                    requires_training: sampleResource.requires_training,
                    max_concurrent_teams: sampleResource.max_concurrent_teams,
                  },
                  team: { id: 1, name: 'Echipa 1' },
                  is_first_reservation: false,
                  has_completed_training: true,
                },
              ]
            : [],
      });
    }).as('getPending');

    cy.intercept('GET', '**/reservations/needs-review', {
      statusCode: 200,
      body: [],
    });

    cy.intercept('POST', '**/reservations/101/approve', (req) => {
      currentStatus = 'APPROVED';
      req.reply({
        statusCode: 200,
        body: buildReservation(),
      });
    }).as('approveRequest');
  }

  function loginAsDemoRole(roleLabel: 'Student' | 'Administrator') {
    cy.visit('/conectare');
    cy.contains('h1', 'Research Resource Manager').should('be.visible');

    cy.get('body').then(($body) => {
      if ($body.find('button:contains("Continuă cu Google")').length > 0) {
        cy.contains('button', 'Continuă cu Google').click();
        cy.contains('button', roleLabel).click();
      } else {
        cy.contains('button', `${roleLabel} test`).click();
      }
    });

    cy.wait('@demoLogin');
    cy.url().should('not.include', '/conectare');
  }

 beforeEach(() => {
    // Ignorăm eroarea internă de profilare Next.js dev mode din Firefox
    cy.on('uncaught:exception', (err) => {
      if (err.message.includes('Performance.measure')) {
        return false;
      }
      return true;
    });

    setupApiMocks();
  });

  it('1. Blochează accesul unui Student la pagina de administrare (/admin)', () => {
    loginAsDemoRole('Student');

    cy.visit('/admin');
    cy.contains('h1', 'Cereri primite').should('not.exist');
  });

  it('2. Administratorul vizualizează filtrele, detaliile și aprobă o cerere primită', () => {
    loginAsDemoRole('Administrator');

    // După login, Administratorul este redirecționat automat la /admin/cereri
    cy.url().should('include', '/admin/cereri');
    cy.wait('@getPending');

    // Verificăm antetul și filtrele paginii
    cy.contains('h1', 'Cereri primite').should('be.visible');
    cy.get('input[aria-label="Caută"]').should('be.visible');
    cy.contains('button', 'Toate').should('be.visible');
    cy.contains('button', 'În așteptare').should('be.visible');
    cy.contains('button', 'Necesită instruire').should('be.visible');
    cy.contains('button', 'Reanalizare').should('be.visible');

    // Filtrăm cererile în așteptare și deschidem dialogul de detalii
    cy.contains('button', 'În așteptare').click();
    cy.contains('Laborator Robotică C304').should('be.visible');
    cy.contains('button', 'Detalii').first().click();
    cy.contains('Detalii cerere').should('be.visible');

    // Aprobăm cererea direct din dialogul "Detalii cerere" și verificăm mesajul de confirmare
    cy.get('dialog[open]').contains('button', 'Aprobă').click();
    cy.wait('@approveRequest');

    cy.get('[role="status"]')
      .should('be.visible')
      .and('contain.text', 'Cererea lui Maria Lungu pentru Laborator Robotică C304 a fost aprobată');
  });
});