import { createRemoteJWKSet, jwtVerify } from "jose";
import { currentUser, signIn, UserRow } from "./accounts";
import { Env, payload, RequestError, str } from "./common";

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);
function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
function random() {
  return encode(crypto.getRandomValues(new Uint8Array(32)));
}
async function challenge(input: string) {
  return encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input))
    )
  );
}
interface Flow {
  id: string;
  challenge: string;
  verifier: string;
  nonce: string;
  platform: string;
  automatic: number;
  link_user: string | null;
  identity: string;
}
interface Identity {
  sub: string;
  email: string;
  firstName: string;
  lastName: string;
}

function returnToApp(env: Env, flow: Flow, params: Record<string, string>) {
  const query = new URLSearchParams({ state: flow.id, ...params }).toString();
  const native = flow.platform !== "web";
  const target = native
    ? "ladduzabardast://oauth/google?" + query
    : env.GOOGLE_WEB_ORIGIN + "/google-sign-in#" + query;
  if (!native || flow.automatic)
    return new Response(null, { status: 303, headers: { Location: target } });
  return new Response(
    '<meta name="viewport" content="width=device-width"><a href="' +
      target.replaceAll("&", "&amp;") +
      '">Open Laddu Zabardast</a>',
    {
      headers: {
        "Content-Type": "text/html",
        "Content-Security-Policy":
          "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      },
    }
  );
}

export async function googleRoute(request: Request, env: Env, path: string) {
  if (!path.startsWith("/auth/google/")) return;
  const enabled = !!(
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.GOOGLE_CALLBACK_URL &&
    env.GOOGLE_WEB_ORIGIN
  );
  if (path === "/auth/google/status" && request.method === "GET")
    return Response.json({ enabled });
  if (!enabled) throw new RequestError("Google sign-in is unavailable", 503);
  if (path === "/auth/google/start" && request.method === "POST") {
    const body = await payload(request);
    const platform = str(body.platform);
    if (
      !["web", "ios", "android"].includes(platform) ||
      !/^[\w-]{43}$/.test(str(body.challenge))
    )
      throw new RequestError("invalid Google sign-in request");
    if (
      platform === "web" &&
      request.headers.get("Origin") !== env.GOOGLE_WEB_ORIGIN
    )
      throw new RequestError("invalid storefront origin");
    if (
      body.link &&
      platform !== "web" &&
      !request.headers.get("Authorization")?.startsWith("Bearer ")
    )
      throw new RequestError("sign in again before connecting Google");
    const link = body.link ? (await currentUser(request, env)).id : null;
    const state = random(),
      verifier = random(),
      nonce = random();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM google_flows WHERE expires<=unixepoch()"),
      env.DB.prepare(
        "INSERT INTO google_flows(id,challenge,verifier,nonce,platform,automatic,link_user,expires) VALUES (?,?,?,?,?,?,?,unixepoch()+600)"
      ).bind(
        state,
        body.challenge,
        verifier,
        nonce,
        platform,
        body.automaticReturn ? 1 : 0,
        link
      ),
    ]);
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      redirect_uri: env.GOOGLE_CALLBACK_URL!,
      response_type: "code",
      scope: "openid email profile",
      prompt: "select_account",
      state,
      nonce,
      code_challenge: await challenge(verifier),
      code_challenge_method: "S256",
    });
    return Response.json({
      state,
      url: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    });
  }
  if (path === "/auth/google/callback" && request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const flow = await env.DB.prepare(
      "UPDATE google_flows SET status='exchanging' WHERE id=? AND status='pending' AND expires>unixepoch() RETURNING *"
    )
      .bind(params.get("state") || "")
      .first<Flow>();
    if (!flow)
      throw new RequestError("Google sign-in expired or was already used");
    if (params.has("error") || !params.get("code")) {
      const cancelled = params.get("error") === "access_denied";
      if (!cancelled) console.warn("Google sign-in failed", { stage: "callback" });
      return returnToApp(env, flow, {
        error: cancelled ? "cancelled" : "failed",
      });
    }
    let stage = "token_exchange";
    let providerError: string | undefined;
    try {
      const exchange = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        redirect: "manual",
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: params.get("code")!,
          code_verifier: flow.verifier,
          client_id: env.GOOGLE_CLIENT_ID!,
          client_secret: env.GOOGLE_CLIENT_SECRET!,
          redirect_uri: env.GOOGLE_CALLBACK_URL!,
        }),
      });
      if (!exchange.ok) {
        const failure = await exchange.json<{ error?: string }>().catch(() => null);
        const error = failure?.error;
        providerError = error && [
          "invalid_client", "invalid_grant", "invalid_request",
          "unauthorized_client", "redirect_uri_mismatch",
        ].includes(error) ? error : `http_${exchange.status}`;
        throw new Error("token exchange failed");
      }
      stage = "identity_token";
      const { id_token } = await exchange.json<{ id_token: string }>();
      const { payload: claims } = await jwtVerify(id_token, keys, {
        algorithms: ["RS256"],
        issuer: ["accounts.google.com", "https://accounts.google.com"],
        audience: env.GOOGLE_CLIENT_ID!,
        requiredClaims: [
          "exp",
          "iat",
          "sub",
          "nonce",
          "email",
          "email_verified",
        ],
      });
      stage = "identity_claims";
      if (
        claims.nonce !== flow.nonce ||
        claims.email_verified !== true ||
        (claims.azp && claims.azp !== env.GOOGLE_CLIENT_ID) ||
        !str(claims.email) ||
        !str(claims.sub)
      )
        throw new Error("invalid Google identity");
      const identity: Identity = {
        sub: claims.sub!,
        email: str(claims.email),
        firstName: str(claims.given_name),
        lastName: str(claims.family_name),
      };
      const code = random();
      stage = "handoff";
      await env.DB.prepare(
        "UPDATE google_flows SET identity=?, handoff=?,status='ready',expires=unixepoch()+180 WHERE id=?"
      )
        .bind(JSON.stringify(identity), await challenge(code), flow.id)
        .run();
      return returnToApp(env, flow, { code });
    } catch (error) {
      const code = error instanceof Error && "code" in error ? error.code : null;
      const verificationError =
        stage === "identity_token" && typeof code === "string" &&
        /^ERR_(?:JWT|JWS|JWKS|JOSE)_[A-Z_]+$/.test(code) ? code : undefined;
      console.warn("Google sign-in failed", {
        stage,
        reason: providerError ?? verificationError,
      });
      return returnToApp(env, flow, { error: "failed" });
    }
  }
  if (path !== "/auth/google/complete" || request.method !== "POST")
    throw new RequestError("page not found", 404);
  const body = await payload(request);
  const flow = await env.DB.prepare(
    "DELETE FROM google_flows WHERE id=? AND status='ready' AND expires>unixepoch() AND challenge=? AND handoff=? RETURNING *"
  )
    .bind(
      str(body.state),
      await challenge(str(body.verifier)),
      await challenge(str(body.code))
    )
    .first<Flow>();
  if (!flow)
    throw new RequestError("Google sign-in expired or was already used");
  if (
    flow.platform === "web" &&
    request.headers.get("Origin") !== env.GOOGLE_WEB_ORIGIN
  )
    throw new RequestError("invalid storefront origin");
  const who: Identity = JSON.parse(flow.identity);
  let user: UserRow | null;
  if (flow.link_user) {
    const session = await currentUser(request, env);
    if (
      session.id !== flow.link_user ||
      session.email.toLowerCase() !== who.email.toLowerCase()
    )
      throw new RequestError(
        "choose the Google account matching your store account"
      );
    user = await env.DB.prepare(
      "UPDATE OR IGNORE users SET googleSubject=? WHERE id=? AND (googleSubject IS NULL OR googleSubject=?) RETURNING *"
    )
      .bind(who.sub, session.id, who.sub)
      .first<UserRow>();
    if (!user)
      throw new RequestError("this Google account is already connected");
  } else {
    await env.DB.prepare(
      "INSERT INTO users(id,email,googleSubject,firstName,lastName,createdAt) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING"
    )
      .bind(
        crypto.randomUUID(),
        who.email,
        who.sub,
        who.firstName,
        who.lastName,
        new Date().toISOString()
      )
      .run();
    user = await env.DB.prepare("SELECT * FROM users WHERE googleSubject=?")
      .bind(who.sub)
      .first<UserRow>();
    if (!user)
      throw new RequestError(
        "An account already uses this email. Sign in with your password, then connect Google under Profile → Security."
      );
  }
  return signIn(env, user, "Google sign-in successful");
}
