// Only named operations are available to the authenticated Next.js server.
const summary = "id,slug,destination,days,start_date,centroid_lat,centroid_lng,created_at";
const profile = "diet,budget,pace,interests,notes,updated_at";
export const statements = {
  register: `INSERT INTO users(id,email,google_sub)
    SELECT ?,email,? FROM allowed_emails WHERE email=? ON CONFLICT DO NOTHING`,
  login: `INSERT INTO sessions(hash,user_id,expires)
    SELECT ?,u.id,unixepoch()+2592000 FROM users u JOIN allowed_emails a ON a.email=u.email
    WHERE u.google_sub=? AND u.email=? RETURNING user_id`,
  session: `SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id
    JOIN allowed_emails a ON a.email=u.email WHERE s.hash=? AND s.expires>unixepoch()`,
  logout: "DELETE FROM sessions WHERE hash=? OR expires<=unixepoch()",
  list: `SELECT ${summary} FROM trips WHERE user_id=? AND is_saved=1 ORDER BY created_at DESC LIMIT 100`,
  trip: `SELECT ${summary},user_id,travel_style,airport_entry,airport_exit,document,share_token,is_saved FROM trips WHERE slug=?`,
  publicTrip: "SELECT slug,destination,days,start_date,document,created_at FROM trips WHERE share_token=?",
  draft: `INSERT INTO trips(id,slug,user_id,destination,days,travel_style,start_date,document,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?9,?9) RETURNING id,slug`,
  finalize: `UPDATE trips SET document=?,days=coalesce(?,days),centroid_lat=?,centroid_lng=?,updated_at=? WHERE id=? RETURNING id`,
  discard: "DELETE FROM trips WHERE id=? AND is_saved=0 AND share_token IS NULL",
  update: "UPDATE trips SET document=?,centroid_lat=?,centroid_lng=?,updated_at=? WHERE slug=? AND user_id=? RETURNING id",
  save: "UPDATE trips SET is_saved=1 WHERE slug=? AND user_id=? RETURNING id",
  remove: "DELETE FROM trips WHERE slug=? AND user_id=? RETURNING id",
  share: `UPDATE trips SET share_token=CASE WHEN ?1 IS NULL THEN NULL ELSE coalesce(share_token,?1) END
    WHERE slug=?2 AND user_id=?3 RETURNING share_token`,
  date: "UPDATE trips SET start_date=?,updated_at=? WHERE slug=? AND user_id=? RETURNING id",
  profile: `SELECT ${profile} FROM user_profiles WHERE user_id=?`,
  saveProfile: `INSERT INTO user_profiles(user_id,diet,budget,pace,interests,notes,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?7,?7) ON CONFLICT(user_id) DO UPDATE SET diet=excluded.diet,budget=excluded.budget,
    pace=excluded.pace,interests=excluded.interests,notes=excluded.notes,updated_at=excluded.updated_at RETURNING ${profile}`,
  budget: "SELECT * FROM trip_budgets WHERE trip_id=?",
  rate: "UPDATE trip_budgets SET gbp_rate=?,gbp_rate_date=? WHERE trip_id=?",
  saveBudget: `INSERT INTO trip_budgets(trip_id,currency,gbp_rate,gbp_rate_date,days,created_at,updated_at)
    VALUES(?,?,?,?,?,?6,?6) ON CONFLICT(trip_id) DO UPDATE SET currency=excluded.currency,gbp_rate=excluded.gbp_rate,
    gbp_rate_date=excluded.gbp_rate_date,days=excluded.days,updated_at=excluded.updated_at RETURNING *`,
  editDay: "UPDATE trip_budgets SET days=?,updated_at=? WHERE trip_id=? AND days=? RETURNING trip_id",
};

export default {
  async fetch(request, env) {
    const encode = new TextEncoder();
    const auth = encode.encode(request.headers.get("Authorization") ?? "");
    const expected = encode.encode("Bearer " + env.ATLAS_DB_KEY);
    if (!env.ATLAS_DB_KEY || request.method !== "POST" || auth.length !== expected.length ||
        !crypto.subtle.timingSafeEqual(auth, expected)) return new Response(null,{status:403});
    try {
      const {op,args} = await request.json();
      if (!Object.hasOwn(statements,op)) return new Response(null,{status:400});
      const {results} = await env.DB.prepare(statements[op]).bind(...args).all();
      return Response.json(results,{headers:{"Cache-Control":"no-store"}});
    } catch {
      return new Response(null,{status:500});
    }
  }
};
