/**
 * Separate authentication & password-rotation endpoints for `/clinic` and `/doctor`:
 * - GET    `?scope=clinic|doctor`: returns `{ authenticated: boolean, scope }`
 * - POST   `{ scope, password }`: verifies against salted `scrypt` hash & sets HttpOnly cookie
 * - PATCH  `{ scope, currentPassword, newPassword }`: updates salted `scrypt` hash & refreshes cookie
 * - DELETE `?scope=clinic|doctor`: signs out that portal only
 */
import { NextResponse } from "next/server";
import {
  changePortalPassword,
  createPortalSessionToken,
  getCookieName,
  isClinicPortalAuthenticated,
  isDoctorPortalAuthenticated,
  verifyPortalPassword,
  type PortalScope,
} from "@/app/lib/clinicAuth";

function parseScope(raw: string | null | undefined): PortalScope {
  return raw === "doctor" ? "doctor" : "clinic";
}

function isSecureRequest(request: Request): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = parseScope(searchParams.get("scope"));
  const authenticated =
    scope === "doctor"
      ? await isDoctorPortalAuthenticated()
      : await isClinicPortalAuthenticated();

  return NextResponse.json({ authenticated, scope });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      scope?: PortalScope;
      password?: string;
    };
    const scope = parseScope(body.scope);
    const password = body.password || "";

    if (!(await verifyPortalPassword(scope, password))) {
      return NextResponse.json(
        {
          error:
            scope === "doctor"
              ? "Incorrect Doctor passcode. Please try again."
              : "Incorrect Clinic passcode. Please try again.",
        },
        { status: 401 }
      );
    }

    const token = await createPortalSessionToken(scope);
    const response = NextResponse.json({ ok: true, authenticated: true, scope });
    response.cookies.set(getCookieName(scope), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      scope?: PortalScope;
      currentPassword?: string;
      newPassword?: string;
    };
    const scope = parseScope(body.scope);
    const authed =
      scope === "doctor"
        ? await isDoctorPortalAuthenticated()
        : await isClinicPortalAuthenticated();

    if (!authed) {
      return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
    }

    const result = await changePortalPassword(
      scope,
      body.currentPassword || "",
      body.newPassword || ""
    );

    if (!result.ok || !result.newToken) {
      return NextResponse.json(
        { error: result.error || "Could not update password." },
        { status: 400 }
      );
    }

    const response = NextResponse.json({ ok: true, scope });
    response.cookies.set(getCookieName(scope), result.newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = parseScope(searchParams.get("scope"));
  const response = NextResponse.json({ ok: true, authenticated: false, scope });
  response.cookies.delete(getCookieName(scope));
  return response;
}
