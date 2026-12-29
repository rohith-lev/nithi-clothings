import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { connectToDatabase } from "@/lib/mongodb";
import Customer from "@/lib/models/Customer";
import { signToken, checkRateLimit, getClientIp } from "@/lib/auth";
import { sendPasswordResetOtpEmail } from "@/services/notificationService";

function hashPassword(password: string, customSalt?: string): string {
  const salt = customSalt || crypto.randomBytes(16).toString("hex");
  const iterations = 100000;
  const hash = crypto.pbkdf2Sync(password, salt, iterations, 64, "sha512").toString("hex");
  return `${salt}:${iterations}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): { valid: boolean; needsRehash: boolean } {
  if (!storedHash || !password) return { valid: false, needsRehash: false };

  // Modern salted format: salt:iterations:hash
  if (storedHash.includes(":")) {
    const parts = storedHash.split(":");
    if (parts.length === 3) {
      const [salt, iterStr, hash] = parts;
      const iterations = parseInt(iterStr, 10) || 100000;
      const computed = crypto.pbkdf2Sync(password, salt, iterations, 64, "sha512").toString("hex");
      try {
        const bufA = Buffer.from(computed, "hex");
        const bufB = Buffer.from(hash, "hex");
        const valid = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
        return { valid, needsRehash: iterations < 100000 };
      } catch {
        return { valid: false, needsRehash: false };
      }
    }
  }

  // Legacy format (static salt, 1000 iterations) with timing-safe comparison
  const legacyHash = crypto.pbkdf2Sync(password, "nithi_collections_salt_2026", 1000, 64, "sha512").toString("hex");
  try {
    const bufA = Buffer.from(legacyHash, "hex");
    const bufB = Buffer.from(storedHash, "hex");
    const valid = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
    return { valid, needsRehash: valid };
  } catch {
    return { valid: false, needsRehash: false };
  }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`cust-auth:${ip}`, 30, 60 * 1000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many sign-in attempts. Please wait a moment." },
      { status: 429 }
    );
  }

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action.trim() : "";

    // ── 1. ACTION: FORGOT PASSWORD (Send 6-Digit OTP via Email) ───────────────
    if (action === "forgot-password") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const identifier = typeof body.identifier === "string" ? body.identifier.trim() : email;

      if (!identifier) {
        return NextResponse.json(
          { success: false, error: "Please enter your registered email address or phone number." },
          { status: 400 }
        );
      }

      const isEmail = identifier.includes("@");
      const cleanPhone = !isEmail ? identifier.replace(/[^0-9]/g, "").slice(-10) : "";
      const cleanEmail = isEmail ? identifier.toLowerCase() : "";

      const customer = await Customer.findOne(
        cleanEmail ? { email: cleanEmail } : { phone: new RegExp(`${cleanPhone}$`) }
      );

      if (!customer) {
        return NextResponse.json(
          { success: false, error: "No account found with this email or phone number." },
          { status: 404 }
        );
      }

      const targetEmail = customer.email || cleanEmail;
      if (!targetEmail) {
        return NextResponse.json(
          { success: false, error: "No email address registered for this account. Please contact support." },
          { status: 400 }
        );
      }

      // Generate secure 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      customer.resetOtp = otp;
      customer.resetOtpExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 mins expiry
      await customer.save();

      // Dispatch OTP Email
      await sendPasswordResetOtpEmail({
        email: targetEmail,
        name: customer.name || "Valued Customer",
        otp,
      });

      return NextResponse.json({
        success: true,
        message: "If an email is registered with this account, a 6-digit verification OTP has been sent.",
      });
    }

    // ── 2. ACTION: RESET PASSWORD (Verify OTP & Update Password) ─────────────
    if (action === "reset-password") {
      const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : identifier;
      const otp = typeof body.otp === "string" ? body.otp.trim() : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

      if (!otp || otp.length !== 6) {
        return NextResponse.json(
          { success: false, error: "Please enter the valid 6-digit verification OTP sent to your email." },
          { status: 400 }
        );
      }

      if (!newPassword || newPassword.length < 6) {
        return NextResponse.json(
          { success: false, error: "New password must be at least 6 characters long." },
          { status: 400 }
        );
      }

      const isEmail = email.includes("@");
      const cleanPhone = !isEmail ? email.replace(/[^0-9]/g, "").slice(-10) : "";
      const cleanEmail = isEmail ? email.toLowerCase() : "";

      const customer = await Customer.findOne(
        cleanEmail ? { email: cleanEmail } : { phone: new RegExp(`${cleanPhone}$`) }
      );

      if (!customer) {
        return NextResponse.json(
          { success: false, error: "Account not found." },
          { status: 404 }
        );
      }

      const storedOtp = customer.resetOtp || "";
      const otpBufA = Buffer.from(storedOtp, "utf-8");
      const otpBufB = Buffer.from(otp, "utf-8");
      const otpValid = storedOtp.length > 0 && otpBufA.length === otpBufB.length && crypto.timingSafeEqual(otpBufA, otpBufB);
      if (!otpValid) {
        return NextResponse.json(
          { success: false, error: "Invalid OTP code. Please check your email or request a new OTP." },
          { status: 400 }
        );
      }

      if (customer.resetOtpExpires && new Date(customer.resetOtpExpires) < new Date()) {
        return NextResponse.json(
          { success: false, error: "Verification OTP has expired. Please request a new one." },
          { status: 400 }
        );
      }

      // Update password hash and clear OTP
      customer.passwordHash = hashPassword(newPassword);
      customer.resetOtp = "";
      customer.resetOtpExpires = undefined;
      await customer.save();

      return NextResponse.json({
        success: true,
        message: "Password reset successfully! You can now sign in with your new password.",
      });
    }

    // ── 3. STANDARD SIGN-IN / SIGN-UP (All 5 Fields Strictly Required) ────────
    const rawIdentifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    const rawName = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
    const rawPassword = typeof body.password === "string" ? body.password : "";
    const rawAddress = typeof body.address === "string" ? body.address.trim().slice(0, 300) : "";

    const cleanPhone = (rawPhone || (!rawIdentifier.includes("@") ? rawIdentifier : "")).replace(/[^0-9]/g, "").slice(-10);
    const cleanEmail = (rawEmail || (rawIdentifier.includes("@") ? rawIdentifier : "")).toLowerCase().slice(0, 120);

    if (!rawName) {
      return NextResponse.json(
        { success: false, error: "Full Name is required." },
        { status: 400 }
      );
    }

    if (!cleanPhone || cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      return NextResponse.json(
        { success: false, error: "A valid 10-digit Indian mobile number is required." },
        { status: 400 }
      );
    }

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { success: false, error: "A valid email address is required." },
        { status: 400 }
      );
    }

    if (!rawPassword || !rawPassword.trim()) {
      return NextResponse.json(
        { success: false, error: "Password is required." },
        { status: 400 }
      );
    }

    if (!rawAddress) {
      return NextResponse.json(
        { success: false, error: "Delivery Address is required." },
        { status: 400 }
      );
    }

    // Lookup existing customer (prefer phone, then email)
    let customer = await Customer.findOne({ phone: new RegExp(`${cleanPhone}$`) });
    if (!customer) {
      customer = await Customer.findOne({ email: cleanEmail });
    }

    if (customer) {
      if (customer.passwordHash) {
        const check = verifyPassword(rawPassword, customer.passwordHash);
        if (!check.valid) {
          return NextResponse.json(
            { success: false, error: "Incorrect password. Please try again or click Forgot Password." },
            { status: 401 }
          );
        }
        // Upgrade legacy hash format to salted 100k iteration format automatically
        if (check.needsRehash) {
          customer.passwordHash = hashPassword(rawPassword);
          await customer.save();
        }
      } else {
        // Existing guest account without a password must verify ownership via Forgot Password email reset
        return NextResponse.json(
          { success: false, error: "Please use Forgot Password to set a password for your existing account." },
          { status: 403 }
        );
      }
    }

    if (!customer) {
      const customerId = `CUST-${cleanPhone}`;
      customer = new Customer({
        customerId,
        name: rawName,
        phone: cleanPhone,
        email: cleanEmail,
        address: rawAddress,
        addressLine: rawAddress,
        state: "Tamil Nadu",
        passwordHash: hashPassword(rawPassword),
      });
      await customer.save();
    } else {
      let needsSave = false;
      if (rawName && (!customer.name || customer.name.startsWith("Customer "))) {
        customer.name = rawName;
        needsSave = true;
      }
      if (cleanPhone && !customer.phone) {
        customer.phone = cleanPhone;
        needsSave = true;
      }
      if (cleanEmail && !customer.email) {
        customer.email = cleanEmail;
        needsSave = true;
      }
      if (rawAddress && customer.address !== rawAddress) {
        customer.address = rawAddress;
        customer.addressLine = rawAddress;
        needsSave = true;
      }
      if (needsSave) {
        await customer.save();
      }
    }

    const tokenPayload = {
      customerId: customer.customerId,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      role: "Customer",
    };

    const token = signToken(tokenPayload, "30d");

    const response = NextResponse.json({
      success: true,
      token,
      customer: {
        customerId: customer.customerId,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address || "",
        addressLine: customer.addressLine || customer.address || "",
        areaLocality: customer.areaLocality || "",
        city: customer.city || "",
        state: customer.state || "Tamil Nadu",
        pincode: customer.pincode || "",
        createdAt: customer.createdAt,
      },
      message: "Customer signed in successfully.",
    });

    response.cookies.set("nithi_customer_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60, // 30 days
      path: "/",
    });

    return response;
  } catch (error: any) {
    console.error("Customer auth error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to process customer authentication." },
      { status: 500 }
    );
  }
}
