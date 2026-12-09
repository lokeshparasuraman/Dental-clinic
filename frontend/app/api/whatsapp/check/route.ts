/**
 * POST /api/whatsapp/check
 * Verifies whether a patient's mobile number is valid / reachable on WhatsApp.
 * Used live in the Reception Portal while entering patient phone numbers.
 */
import { NextResponse } from "next/server";
import { isClinicAuthenticated } from "@/app/lib/clinicAuth";
import { checkPhoneHasWhatsApp } from "@/app/lib/whatsappCloud";

export async function POST(request: Request) {
  if (!(await isClinicAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { phone?: string };
    const phone = body.phone?.trim() || "";
    if (phone.length < 6) {
      return NextResponse.json({
        hasWhatsApp: false,
        status: "invalid",
        normalizedPhone: "",
        message: "Enter a full 10-digit mobile number to check WhatsApp.",
      });
    }

    const result = await checkPhoneHasWhatsApp(phone);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
