import { currentUser } from "./accounts";
import { type Env, RequestError } from "./common";

export async function adminUserContacts(request: Request, env: Env) {
  const user = await currentUser(request, env);
  if (user.role !== "admin") throw new RequestError("admin access required", 403);
  if (request.method !== "GET") throw new RequestError("method not allowed", 405);
  const { results } = await env.DB.prepare(`
    SELECT id, trim(firstName || ' ' || lastName) AS name, email,
      coalesce(nullif(trim(phone), ''), (
        SELECT trim(json_extract(address.value, '$.phone'))
        FROM json_each(users.addresses) AS address
        WHERE trim(json_extract(address.value, '$.phone')) <> ''
        ORDER BY json_extract(address.value, '$.isDefault') DESC, address.key
        LIMIT 1
      ), '') AS phone
    FROM users
    ORDER BY lower(name), email
  `).all<{ id: string; name: string; email: string; phone: string }>();
  return Response.json({ users: results }, { headers: { "Cache-Control": "private, no-store" } });
}
