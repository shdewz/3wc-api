import { Request, Response, Router } from 'express';
import { requireAuth } from '@middleware/require-auth.js';
import { verifyCsrf } from '@middleware/csrf.js';
import { attachTournamentSlug, requireRegistrationOpen } from '@middleware/status-gate.js';
import { getUserById } from '@services/user.js';
import { resolveTournament } from '@services/tournament-status.js';
import { pool } from '@db/index.js';

const router = Router();

router.post(
  '/register',
  attachTournamentSlug(),
  requireRegistrationOpen,
  requireAuth,
  verifyCsrf,
  async (req: Request, res: Response) => {
    const session = (req as any).user!;
    const readRules = String(req.body?.read_rules ?? '').toLowerCase() === 'true';
    const wantsCaptain = String(req.body?.wants_captain ?? '').toLowerCase() === 'true';

    if (!readRules) {
      return res.redirect(
        303,
        '/register?error=' + encodeURIComponent('You must confirm that you have read the rules.')
      );
    }

    const dbUser = await getUserById(session.sub);
    if (!dbUser) {
      return res.redirect(
        303,
        '/register?error=' + encodeURIComponent('Account not found. Please re-login.')
      );
    }
    if (!dbUser.discord_id) {
      return res.redirect(
        303,
        '/register?error=' + encodeURIComponent('Discord must be linked before registering.')
      );
    }

    const tournament = await resolveTournament(
      typeof req.query.slug === 'string' ? req.query.slug : undefined
    );

    await pool.query(
      `
      INSERT INTO tournament_user_registrations
        (tournament_id, user_id, registered, wants_captain, updated_at)
      VALUES ($1, $2, TRUE, $3, now())
      ON CONFLICT (tournament_id, user_id) DO UPDATE SET
        registered = TRUE,
        wants_captain = EXCLUDED.wants_captain,
        updated_at = now()
      `,
      [tournament.id, session.sub, wantsCaptain]
    );

    return res.redirect(303, '/register/success');
  }
);

router.post(
  '/unregister',
  attachTournamentSlug(),
  requireRegistrationOpen,
  requireAuth,
  verifyCsrf,
  async (req: Request, res: Response) => {
    const session = (req as any).user!;
    const tournament = await resolveTournament(
      typeof req.query.slug === 'string' ? req.query.slug : undefined
    );

    await pool.query(
      `
      UPDATE tournament_user_registrations
      SET registered = FALSE,
          wants_captain = FALSE,
          updated_at = now()
      WHERE tournament_id = $1 AND user_id = $2
      `,
      [tournament.id, session.sub]
    );

    return res.redirect(303, '/');
  }
);

router.get('/registrations', async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');

  const tournament = await resolveTournament(
    typeof req.query.slug === 'string' ? req.query.slug : undefined
  );
  const onlyValid = req.query.onlyValid === 'true';

  const whereClause = onlyValid ? 'AND u.global_rank >= 100 AND u.global_rank <= 999' : '';

  const { rows } = await pool.query(
    `
    SELECT u.user_id, u.username, u.discord_id, u.discord_username, u.country_code, u.global_rank, u.avatar_url
    FROM tournament_user_registrations AS registration
    JOIN users AS u ON u.user_id = registration.user_id
    WHERE registration.tournament_id = $1 AND registration.registered = TRUE
    ${whereClause}
    ORDER BY u.country_code ASC, u.global_rank ASC
    `,
    [tournament.id]
  );

  return res.json(rows);
});

export default router;
