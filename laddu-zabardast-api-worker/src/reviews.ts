import { currentUser } from "./accounts";
import { Env, payload, RequestError, str } from "./common";
export async function reviewRoute(request: Request, env: Env, path: string) {
  const match =
    /^\/(?:products\/([^/]+)\/reviews(?:\/([^/]+))?|reviews\/([^/]+))$/.exec(
      path
    );
  if (!match) return;
  const [, product, idA, idB] = match,
    id = idA || idB;
  if (request.method === "GET" && product && !id) {
    const rows = await env.DB.prepare(
      "SELECT packet FROM reviews WHERE product_id=? ORDER BY json_extract(packet,'$.pinned') DESC,json_extract(packet,'$.createdAt') DESC"
    )
      .bind(product)
      .all<{ packet: string }>();
    return Response.json({
      reviews: rows.results.map((row) => JSON.parse(row.packet)),
    });
  }
  const user = await currentUser(request, env);
  const now = new Date().toISOString();
  const body = request.method === "DELETE" ? {} : await payload(request);
  const rating = body.rating,
    comment = str(body.comment);
  if (
    ["PUT", "POST"].includes(request.method) &&
    (typeof rating !== "number" ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !comment)
  )
    throw new RequestError(
      "valid rating (1-5) and non-empty comment are required"
    );
  if (request.method === "POST" && product && !id) {
    const id = crypto.randomUUID();
    const review = {
      id,
      _id: id,
      productId: product,
      userId: user.id,
      userName: [user.firstName, user.lastName].filter(Boolean).join(" "),
      rating,
      comment,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    await env.DB.prepare("INSERT INTO reviews(id,packet) VALUES (?,?)")
      .bind(id, JSON.stringify(review))
      .run();
    return Response.json({ success: true, review }, { status: 201 });
  }
  if (!id) throw new RequestError("method not allowed", 405);
  const filter =
    " WHERE id=? AND (? OR user_id=?) AND (? IS NULL OR product_id=?)";
  const args = [
    id,
    user.role === "admin" ? 1 : 0,
    user.id,
    product || null,
    product || null,
  ];
  let row;
  if (request.method === "DELETE")
    row = await env.DB.prepare(
      "DELETE FROM reviews" + filter + " RETURNING packet"
    )
      .bind(...args)
      .first();
  else if (request.method === "PUT")
    row = await env.DB.prepare(
      "UPDATE reviews SET packet=json_patch(packet,?)" +
        filter +
        " RETURNING packet"
    )
      .bind(JSON.stringify({ rating, comment, updatedAt: now }), ...args)
      .first<{ packet: string }>();
  else if (
    request.method === "PATCH" &&
    user.role === "admin" &&
    typeof body.pinned === "boolean"
  )
    row = await env.DB.prepare(
      "UPDATE reviews SET packet=json_patch(packet,?) WHERE id=? RETURNING packet"
    )
      .bind(JSON.stringify({ pinned: body.pinned }), id)
      .first<{ packet: string }>();
  else throw new RequestError("access denied", 403);
  if (!row) throw new RequestError("review not found", 404);
  return Response.json({
    success: true,
    review: JSON.parse(String(row.packet)),
    message: "Review updated",
  });
}
