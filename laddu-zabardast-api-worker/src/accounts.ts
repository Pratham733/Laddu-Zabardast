import { pinStateOptions, stateForAddress, stateMatchesPin } from "../../laddu-zabardast-fe/src/lib/pin-state";
import bcrypt from "bcryptjs";
import {
  digest,
  Env,
  payload,
  RequestError,
  secret,
  sendEmail,
  str,
} from "./common";

interface Address {
  id: string;
  _id: string;
  label: string;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  phone?: string;
  isDefault: boolean;
}

export interface UserRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  password: string | null;
  googleSubject: string | null;
  addresses: string;
  phone: string | null;
  picture: string | null;
  photoURL: string | null;
  createdAt: string;
}

export function userView(row: UserRow) {
  const { password, googleSubject, addresses, ...publicFields } = row;
  return {
    ...publicFields,
    userId: row.id,
    _id: row.id,
    googleConnected: !!googleSubject,
    passwordLogin: !!password,
    isAdmin: row.role === "admin",
    addresses: JSON.parse(addresses),
  };
}

const week = 7 * 24 * 60 * 60;

function tokenOf(request: Request): string {
  const auth = request.headers.get("Authorization");
  if (auth) return auth.replace(/^Bearer /, "");
  return (
    request.headers.get("Cookie")?.match(/(?:^|;\s*)authToken=([^;]*)/)?.[1] ||
    ""
  );
}

function sessionCookie(token: string, age: number): string {
  return (
    "authToken=" +
    token +
    "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" +
    age
  );
}

export async function currentUser(
  request: Request,
  env: Env
): Promise<UserRow> {
  const token = tokenOf(request);
  if (!token) throw new RequestError("authorization required", 401);
  const user = await env.DB.prepare(
    "SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE digest=? AND expires>unixepoch()"
  )
    .bind(await digest(token))
    .first<UserRow>();
  if (!user) throw new RequestError("invalid or expired token", 401);
  return user;
}

export async function signIn(env: Env, user: UserRow, message: string) {
  const token = secret();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires<=unixepoch()"),
    env.DB.prepare("INSERT INTO sessions VALUES (?,?,unixepoch()+?)").bind(
      await digest(token),
      user.id,
      week
    ),
  ]);
  return Response.json(
    { token, user: userView(user), message },
    { headers: { "Set-Cookie": sessionCookie(token, week) } }
  );
}

function validPassword(value: unknown, minimum = 1): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length < minimum ||
    new TextEncoder().encode(value).length > 72
  )
    throw new RequestError("Invalid password length");
  return value;
}

async function passwordAuth(request: Request, env: Env, signup: boolean) {
  const body = await payload(request);
  const email = str(body.email);
  const password = validPassword(body.password);
  if (!email) throw new RequestError("missing email or password");
  if (signup) {
    if (!str(body.firstName) || !str(body.lastName))
      throw new RequestError("missing required fields");
    const user = await env.DB.prepare(
      "INSERT INTO users(id,email,password,firstName,lastName,createdAt) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING *"
    )
      .bind(
        crypto.randomUUID(),
        email,
        await bcrypt.hash(password, 10),
        str(body.firstName),
        str(body.lastName),
        new Date().toISOString()
      )
      .first<UserRow>();
    if (!user) throw new RequestError("user already exists");
    return signIn(env, user, "Account created successfully");
  }
  const user = await env.DB.prepare("SELECT * FROM users WHERE email=?")
    .bind(email)
    .first<UserRow>();
  if (!user?.password || !(await bcrypt.compare(password, user.password)))
    throw new RequestError("invalid credentials");
  return signIn(env, user, "Logged in successfully");
}

async function reset(request: Request, env: Env, path: string) {
  const body = await payload(request);
  if (path === "/forgot-password") {
    const origin = env.PASSWORD_RESET_WEB_ORIGIN;
    if (!origin || !env.RESEND_API_KEY || !env.ORDER_EMAIL_FROM)
      throw new RequestError(
        "password reset email is currently unavailable",
        503
      );
    const email = str(body.email);
    const code = secret();
    const hash = await digest(code);
    const row = await env.DB.prepare(
      "INSERT INTO password_resets(user_id,digest,issued) SELECT id,?,unixepoch() FROM users WHERE email=? AND password IS NOT NULL " +
        "ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,issued=excluded.issued WHERE issued<=unixepoch()-120 RETURNING user_id"
    )
      .bind(hash, email)
      .first<{ user_id: string }>();
    if (row) {
      try {
        await sendEmail(
          env,
          "reset-" + hash,
          email,
          "Reset your Laddu Zabardast password",
          "This single-use link expires in 30 minutes.\n" +
            origin +
            "/reset-password#" +
            row.user_id +
            "." +
            code
        );
      } catch {
        await env.DB.prepare("DELETE FROM password_resets WHERE digest=?")
          .bind(hash)
          .run();
        console.error("Unable to send password reset email");
      }
    }
    return Response.json({
      message:
        "If this email belongs to an account with a password, we’ll send reset instructions. Check your inbox and spam folder.",
    });
  }
  const [id, code] = str(body.token).split(".");
  if (!id || !code) throw new RequestError("invalid reset link");
  const hash = await digest(code);
  const password = validPassword(body.password, 6);
  const eligible =
    "SELECT user_id FROM password_resets WHERE user_id=? AND digest=? AND issued>unixepoch()-1800";
  if (!(await env.DB.prepare(eligible).bind(id, hash).first()))
    throw new RequestError("invalid or expired reset link");
  const [result] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE users SET password=? WHERE id IN (" + eligible + ")"
    ).bind(await bcrypt.hash(password, 10), id, hash),
    env.DB.prepare(
      "DELETE FROM sessions WHERE user_id IN (" + eligible + ")"
    ).bind(id, hash),
    env.DB.prepare(
      "DELETE FROM password_resets WHERE user_id=? AND digest=?"
    ).bind(id, hash),
  ]);
  if (!result.meta.changes)
    throw new RequestError("invalid or expired reset link");
  return Response.json({
    message: "Password reset. You can now sign in with your new password.",
  });
}

export async function accountRoute(
  request: Request,
  env: Env,
  path: string
): Promise<Response | undefined> {
  const method = request.method;
  if (method === "POST") {
    if (path === "/signup" || path === "/login")
      return passwordAuth(request, env, path === "/signup");
    if (path === "/forgot-password" || path === "/reset-password")
      return reset(request, env, path);
    if (path === "/logout") {
      await env.DB.prepare("DELETE FROM sessions WHERE digest=?")
        .bind(await digest(tokenOf(request)))
        .run();
      return Response.json(
        { message: "Logged out successfully" },
        { headers: { "Set-Cookie": sessionCookie("", 0) } }
      );
    }
  }
  const address =
    /^\/(?:addresses|address)(?:\/(?:create|update|delete))?(?:\/([^/]+))?$/.exec(
      path
    );
  if (
    !address &&
    !["/user", "/profile", "/change-password", "/update-profile"].includes(path)
  )
    return;
  const user = await currentUser(request, env);
  if ((path === "/user" || path === "/profile") && method === "GET")
    return Response.json({ user: userView(user) });
  if (path === "/update-profile" && ["POST", "PUT"].includes(method)) {
    const body = await payload(request);
    const phone = body.phone == null ? null : str(body.phone);
    if (phone && !/^\+?\d{10,15}$/.test(phone))
      throw new RequestError("invalid phone number");
    const updated = await env.DB.prepare(
      "UPDATE users SET firstName=coalesce(?,firstName), lastName=coalesce(?,lastName), phone=coalesce(?,phone) WHERE id=? RETURNING *"
    )
      .bind(
        str(body.firstName) || null,
        str(body.lastName) || null,
        phone,
        user.id
      )
      .first<UserRow>();
    return Response.json({
      message: "Profile updated successfully",
      user: userView(updated!),
    });
  }
  if (path === "/change-password" && method === "POST") {
    const body = await payload(request);
    if (
      !user.password ||
      !(await bcrypt.compare(
        validPassword(body.currentPassword),
        user.password
      ))
    )
      throw new RequestError("incorrect current password");
    const result = await env.DB.prepare(
      "UPDATE users SET password=? WHERE id=? AND password=?"
    )
      .bind(
        await bcrypt.hash(validPassword(body.newPassword), 10),
        user.id,
        user.password
      )
      .run();
    if (!result.meta.changes)
      throw new RequestError("Account changed, please retry");
    return Response.json({ message: "Password changed successfully" });
  }
  if (!address) throw new RequestError("method not allowed", 405);
  const addresses: Address[] = JSON.parse(user.addresses);
  if (method === "GET") return Response.json({ addresses });
  const body = method === "DELETE" ? {} : await payload(request);
  const id = address[1] || str(body.id) || crypto.randomUUID();
  const index = addresses.findIndex((item) => item.id === id);
  if (method === "DELETE" || path.includes("/update/")) {
    if (index < 0) throw new RequestError("address not found");
  }
  if (method === "DELETE") addresses.splice(index, 1);
  else if (method === "POST" || method === "PUT") {
    const phone = str(body.phone);
    if (phone && !/^\+?\d{10,15}$/.test(phone)) throw new RequestError("Enter a valid mobile number");
    const postalCode = str(body.postalCode);
    const submittedState = str(body.state);
    if (!pinStateOptions(postalCode).length) throw new RequestError("Enter a recognised Indian PIN code");
    if (!stateMatchesPin(postalCode, submittedState)) throw new RequestError("State must match the PIN code");
    const item = {
      id,
      _id: id,
      label: str(body.label),
      street: str(body.street),
      city: str(body.city),
      state: stateForAddress(postalCode, submittedState),
      postalCode,
      phone: phone || addresses[index]?.phone,
      country: str(body.country),
      isDefault: body.isDefault === true || !addresses.length,
    };
    if (!item.street || !item.city)
      throw new RequestError("street and city required");
    if (item.isDefault) addresses.forEach((entry) => (entry.isDefault = false));
    if (index < 0) addresses.push(item);
    else addresses[index] = item;
  } else throw new RequestError("method not allowed", 405);
  if (addresses.length && !addresses.some((entry) => entry.isDefault))
    addresses[0].isDefault = true;
  const saved = await env.DB.prepare(
    "UPDATE users SET addresses=? WHERE id=? AND addresses=?"
  )
    .bind(JSON.stringify(addresses), user.id, user.addresses)
    .run();
  if (!saved.meta.changes)
    throw new RequestError("addresses changed, please try again", 409);
  return Response.json({
    message:
      method === "DELETE"
        ? "Address deleted successfully"
        : "Address saved successfully",
    addressId: id,
    addresses,
  });
}
