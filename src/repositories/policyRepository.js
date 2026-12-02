export function policyRepository(db) {
  const tableExists = () =>
    Boolean(
      db
        .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='circulation_policies'")
        .get(),
    );

  return {
    get() {
      if (!tableExists()) return null;
      return db
        .prepare(
          `SELECT p.*, u.username AS updated_by_username
          FROM circulation_policies p
          LEFT JOIN users u ON u.id = p.updated_by_user_id
          WHERE p.id = 1`,
        )
        .get();
    },
    update({
      max_open_loans,
      loan_days,
      max_renewals,
      renewal_days,
      fine_per_day,
      max_fine_per_loan,
      reservation_hold_hours,
      updated_at,
      updated_by_user_id,
    }) {
      return db
        .prepare(
          `UPDATE circulation_policies
          SET max_open_loans = @max_open_loans,
              loan_days = @loan_days,
              max_renewals = @max_renewals,
              renewal_days = @renewal_days,
              fine_per_day = @fine_per_day,
              max_fine_per_loan = @max_fine_per_loan,
              reservation_hold_hours = @reservation_hold_hours,
              updated_at = @updated_at,
              updated_by_user_id = @updated_by_user_id
          WHERE id = 1`,
        )
        .run({
          max_open_loans,
          loan_days,
          max_renewals,
          renewal_days,
          fine_per_day,
          max_fine_per_loan,
          reservation_hold_hours,
          updated_at,
          updated_by_user_id,
        });
    },
  };
}
