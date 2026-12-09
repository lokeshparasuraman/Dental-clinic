/**
 * Separate authentication & password-rotation endpoints for `/reception`, `/doctor`, and `/pharmacy`:
 * - GET    `?scope=reception|doctor|pharmacy`
 * - POST   `{ scope, password }`
 * - PATCH  `{ scope, currentPassword, newPassword }`
 * - DELETE `?scope=reception|doctor|pharmacy`
 */
import { NextResponse } from "next/server";
import {
  changePortalPassword,
  createPortalSessionToken,
  getCookieName,
  isDoctorPortalAuthenticated,
  isPharmacyPortalAuthenticated,
  isReceptionPortalAuthenticated,
  verifyPortalPassword,
  type PortalScope,
} from "@/app/lib/clinicAuth";

function parseScope(raw: string | null | undefined): PortalScope {
  if (raw === "doctor") return "doctor";
  if (raw === "pharmacy") return "pharmacy";
  return "reception";
}

function isSecureRequest(request: Request): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

async function isScopeAuthenticated(scope: PortalScope): Promise<boolean> {
  if (scope === "doctor") return isDoctorPortalAuthenticated();
  if (scope === "pharmacy") return isPharmacyPortalAuthenticated();
  return isReceptionPortalAuthenticated();
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = parseScope(searchParams.get("scope"));
  const authenticated = await isScopeAuthenticated(scope);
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
      const label =
        scope === "doctor"
          ? "Doctor"
          : scope === "pharmacy"
            ? "Pharmacy"
            : "Reception";
      return NextResponse.json(
        { error: `Incorrect ${label} passcode. Please try again.` },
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
    if (!(await isScopeAuthenticated(scope))) {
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
