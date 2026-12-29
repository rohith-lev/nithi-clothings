import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { signToken, checkRateLimit, getClientIp, getAuthUser } from "@/lib/auth";

const IS_PROD = process.env.NODE_ENV === "production";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").toLowerCase().trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_TOTP_SECRET = (process.env.ADMIN_TOTP_SECRET || "").replace(/\s+/g, "").toUpperCase();

/**
 * Timing-safe string comparison to prevent timing-based side-channel attacks on credentials.
 */
function safeCompare(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, "utf-8");
    const bufB = Buffer.from(b, "utf-8");
    if (bufA.length !== bufB.length) {
      crypto.timingSafeEqual(bufA, bufA);
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * RFC 6238 Base32 decoder & TOTP verifier (pure Node crypto, zero extra dependencies).
 * Accepts a +/- 1 time-step (30s) clock drift window.
 */
function decodeBase32(base32: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = base32.replace(/=+$/, "").toUpperCase();
  let bits = "";
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    bits += idx.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function generateTotp(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

function verifyTotp(secretBase32: string, rawCode: string): boolean {
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) return false;
  const nowStep = Math.floor(Date.now() / 1000 / 30);
  for (let delta = -1; delta <= 1; delta++) {
    if (safeCompare(generateTotp(secretBase32, nowStep + delta), code)) {
      return true;
    }
  }
  return false;
}

export async function GET(request: NextRequest) {
  const user = getAuthUser(request);
  if (!user) {
    return NextResponse.json({ success: false, authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ success: true, authenticated: true, user });
}

export async function DELETE() {
  const response = NextResponse.json({ success: true, message: "Logged out successfully." });
  response.cookies.set({
    name: "nithi_admin_token",
    value: "",
    httpOnly: true,
    expires: new Date(0),
    path: "/",
  });
  return response;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  // Strict rate limiting: 5 attempts per 5 minutes per IP in production (10 in dev)
  const maxAttempts = IS_PROD ? 5 : 10;
  const rateLimit = checkRateLimit(`login:${ip}`, maxAttempts, 5 * 60 * 1000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many failed login attempts. Please wait ${rateLimit.resetInSec} seconds before trying again.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": rateLimit.resetInSec.toString(),
        },
      }
    );
  }

  // Enforce strong server-side credentials in production
  if (IS_PROD && (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12)) {
    return NextResponse.json(
      {
        success: false,
        error: "Admin authentication is not securely configured. Set ADMIN_EMAIL and a strong ADMIN_PASSWORD (12+ characters).",
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawEmail = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
    const rawPassword = typeof body.password === "string" ? body.password : "";
    const rawTotp = typeof body.totpCode === "string" ? body.totpCode.trim() : "";

    if (!rawEmail || !rawPassword) {
      return NextResponse.json(
        { success: false, error: "Email and password are required." },
        { status: 400 }
      );
    }

    const effectiveAdminEmail = ADMIN_EMAIL || "admin@nithicollection.com";
    const effectiveAdminPassword = ADMIN_PASSWORD;

    if (!effectiveAdminPassword) {
      return NextResponse.json(
        { success: false, error: "ADMIN_PASSWORD is not configured in environment." },
        { status: 503 }
      );
    }

    const isEmailMatch = safeCompare(rawEmail, effectiveAdminEmail);
    const isPasswordMatch = safeCompare(rawPassword, effectiveAdminPassword);

    if (!isEmailMatch || !isPasswordMatch) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid email or password credentials.",
          attemptsRemaining: rateLimit.remaining,
        },
        { status: 401 }
      );
    }

    // Optional TOTP 2FA verification (enabled whenever ADMIN_TOTP_SECRET is configured)
    const twoFactorConfigured = ADMIN_TOTP_SECRET.length >= 16;
    if (twoFactorConfigured) {
      if (!rawTotp) {
        return NextResponse.json(
          {
            success: false,
            requires2FA: true,
            error: "Enter the 6-digit code from your authenticator app.",
          },
          { status: 401 }
        );
      }
      if (!verifyTotp(ADMIN_TOTP_SECRET, rawTotp)) {
        return NextResponse.json(
          {
            success: false,
            requires2FA: true,
            error: "Invalid 2FA verification code.",
            attemptsRemaining: rateLimit.remaining,
          },
          { status: 401 }
        );
      }
    }

    const user = {
      id: "adm-1",
      name: "Nithi (Founder & Owner)",
      email: effectiveAdminEmail,
      role: "Super Admin",
      avatar: "/nithi-logo.jpg",
      twoFactorEnabled: twoFactorConfigured,
    };

    const token = signToken(user);

    const response = NextResponse.json({ success: true, token, user });

    response.cookies.set({
      name: "nithi_admin_token",
      value: token,
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 hours
      path: "/",
    });

    return response;
  } catch {
    return NextResponse.json(
      { success: false, error: "Authentication failed. Please try again." },
      { status: 500 }
    );
  }
}
