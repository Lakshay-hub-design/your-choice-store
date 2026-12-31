import { z } from "zod";

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name is too long"),

    email: z.string().trim(),

    phone: z.string().trim(),

    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(50, "Password is too long"),

    terms: z.literal(true, {
      error: "You must agree to the Terms and Privacy Policy",
    }),

    registerWith: z.enum(["email", "mobile"]),
  })
  .superRefine((data, ctx) => {
    if (data.registerWith === "email") {
      if (!z.string().email().safeParse(data.email).success) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: "Enter a valid email address",
        });
      }

      if (data.phone && !/^[6-9]\d{9}$/.test(data.phone)) {
        ctx.addIssue({
          code: "custom",
          path: ["phone"],
          message: "Enter a valid 10-digit mobile number",
        });
      }
    }

    if (data.registerWith === "mobile") {
      if (!/^[6-9]\d{9}$/.test(data.phone)) {
        ctx.addIssue({
          code: "custom",
          path: ["phone"],
          message: "Enter a valid 10-digit mobile number",
        });
      }

      if (data.email && !z.string().email().safeParse(data.email).success) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: "Enter a valid email address",
        });
      }
    }
  });
