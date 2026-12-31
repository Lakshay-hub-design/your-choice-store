"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Eye, EyeOff, LockKeyhole, Mail, Phone } from "lucide-react";

import { useRouter, useSearchParams } from "next/navigation";

import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";

import { loginSchema } from "@/features/auth/schemas/loginSchema";

import { loginCustomer } from "@/features/auth/services/authService";

import useAuthStore from "@/store/authStore";

import { sanitizeReturnTo } from "@/lib/authRedirect";

import { Poppins } from "next/font/google";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

function LoginContent() {
  const [loginWith, setLoginWith] = useState("email");
  const [showPassword, setShowPassword] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();

  const returnTo = searchParams.get("returnTo");

  const safeReturnTo = sanitizeReturnTo(returnTo);

  const setAuth = useAuthStore((state) => state.setAuth);

  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
    setError,
  } = useForm({
    resolver: zodResolver(loginSchema),

    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  const onSubmit = async (data) => {
    try {
      const response = await loginCustomer({
        identifier: data.identifier,
        password: data.password,
      });

      const { user, accessToken } = response.data;

      setAuth(user, accessToken);

      router.replace(safeReturnTo);
    } catch (error) {
      const message = error.response?.data?.message || "Unable to sign in. Please try again.";

      setError("root", {
        type: "server",
        message,
      });
    }
  };

  return (
    <main>
      {/* SVG clip path for right panel curve */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <clipPath id="rightPanelCurve" clipPathUnits="objectBoundingBox">
            <path
              d="
                M 0,0
                L 1,0
                L 1,1
                L 0.14,1
                C 0.07,0.92 0.02,0.84 0.02,0.72
                C 0.02,0.58 0.11,0.45 0.11,0.30
                C 0.11,0.18 0.07,0.08 0,0
                Z
              "
            />
          </clipPath>
        </defs>
      </svg>

      <div className="mx-auto grid min-h-screen overflow-hidden bg-white lg:grid-cols-[1.25fr_0.75fr]">
        {/* Login Form */}
        <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-14 xl:px-20">
          <div className="w-full max-w-[520px]">
            {/* Logo */}
            <div className="flex items-center justify-center">
              <Link href="/" className="mb-4 inline-flex items-center sm:mb-10">
                <div className="flex items-center justify-center rounded-xl text-white">
                  <Image src="/images/logo.png" alt="YC Gifts & Toys" width={70} height={70} />
                </div>

                <div>
                  <div className="flex items-center gap-1 text-xl font-bold tracking-tight text-[#242424]">
                    <span className="text-3xl text-[#FF5A5F]">YC</span>
                    GIFTS & TOYS
                  </div>

                  <p className="text-xs text-[#6B7280]">Making Moments Special</p>
                </div>
              </Link>
            </div>

            {/* Mobile Illustration */}
            <div className="mb-8 lg:hidden">
              <div className="text-center">
                <Image
                  src="/images/mobile.png"
                  alt="Gifts and toys"
                  width={300}
                  height={300}
                  className="mx-auto h-auto w-full max-w-[300px] object-contain object-bottom"
                />
              </div>
            </div>

            {/* Heading */}
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-bold tracking-tight text-[#242424] sm:text-3xl">
                Welcome back! 👋
              </h1>

              <p className="mt-3 leading-7 text-[#6B7280]">
                Sign in to continue discovering something special.
              </p>
            </div>

            {/* Email / Mobile Toggle */}
            <div className="mb-5 grid grid-cols-2 rounded-2xl bg-[#F8F6F4] p-1">
              <button
                type="button"
                onClick={() => {
                  setLoginWith("email");
                  resetField("identifier");
                }}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all ${
                  loginWith === "email"
                    ? "bg-white text-[#FF5A5F] shadow-sm ring-1 ring-[#FF5A5F]/30"
                    : "text-[#6B7280]"
                }`}
              >
                <Mail size={18} />
                Email
              </button>

              <button
                type="button"
                onClick={() => {
                  setLoginWith("mobile");
                  resetField("identifier");
                }}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all ${
                  loginWith === "mobile"
                    ? "bg-white text-[#FF5A5F] shadow-sm ring-1 ring-[#FF5A5F]/30"
                    : "text-[#6B7280]"
                }`}
              >
                <Phone size={18} />
                Mobile
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {loginWith === "email" ? (
                <InputField
                  icon={<Mail size={20} />}
                  type="email"
                  placeholder="Email Address"
                  {...register("identifier")}
                  error={errors.identifier?.message}
                />
              ) : (
                <InputField
                  icon={<Phone size={20} />}
                  type="tel"
                  placeholder="Mobile Number"
                  {...register("identifier")}
                  error={errors.identifier?.message}
                />
              )}

              <PasswordField
                placeholder="Password"
                showPassword={showPassword}
                setShowPassword={setShowPassword}
                {...register("password")}
                error={errors.password?.message}
              />

              {/* Forgot Password */}
              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-[#FF5A5F] transition hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>
              {errors.root && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                  <p className="text-sm text-red-600">{errors.root.message}</p>
                </div>
              )}
              {/* Login */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 h-11 w-full rounded-xl bg-[#FF5A5F] font-semibold text-white shadow-[0_10px_25px_rgba(255,90,95,0.22)] transition-all hover:-translate-y-0.5 hover:bg-[#f24d52] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? "Signing In..." : "Sign In →"}
              </button>
            </form>

            {/* Register */}
            <p className="mt-7 text-center text-sm text-[#6B7280]">
              Don&apos;t have an account?{" "}
              <Link
                href={
                  returnTo ? `/register?returnTo=${encodeURIComponent(safeReturnTo)}` : "/register"
                }
                className="font-semibold text-[#FF5A5F] hover:underline"
              >
                Create Account
              </Link>
            </p>
          </div>
        </section>

        {/* Brand Visual */}
        <section
          className="relative hidden overflow-hidden bg-[linear-gradient(155deg,#FF7A65_0%,#FF686B_24%,#EC5B91_50%,#C653C4_72%,#8B4DE8_100%)] lg:flex lg:items-center lg:justify-center"
          style={{
            clipPath: "url(#rightPanelCurve)",
          }}
        >
          {/* Background Decorations */}
          <div className="absolute top-[10%] left-[8%] h-20 w-20 rounded-full bg-[#FFC83D]/20 blur-xl" />

          <div className="absolute top-[15%] right-[8%] h-36 w-36 rounded-full bg-white/10 blur-2xl" />

          <div className="absolute bottom-[10%] left-[5%] h-40 w-40 rounded-full bg-[#7C5CFC]/30 blur-3xl" />

          <div className="relative z-10 flex h-full w-full flex-col px-14 py-16 xl:px-20">
            {/* Brand Message */}
            <div className={`${poppins.className} max-w-lg`}>
              <h2 className="pl-10 text-4xl leading-[1.1] font-medium tracking-tight text-white xl:text-5xl">
                Welcome Back
                <br />
                to Something Special.
              </h2>

              <p className="mt-6 pl-10 text-base leading-8 font-medium text-white/85">
                Your next perfect gift is waiting.
                <br />
                Discover thoughtful surprises for
                <br />
                every special moment.
              </p>
            </div>

            {/* Teddy + Gifts */}
            <div className="absolute right-[-120px] bottom-5 z-10 w-[145%]">
              <Image
                src="/images/hero.png"
                alt="Teddy bear with gifts and balloons"
                width={900}
                height={900}
                priority
                className="h-auto w-full object-contain object-bottom"
              />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}

function InputField({ icon, type, placeholder, error, ...props }) {
  return (
    <div>
      <div
        className={`group flex h-11 items-center gap-3 rounded-xl border bg-white px-4 transition focus-within:ring-4 ${
          error
            ? "border-red-500 focus-within:ring-red-500/10"
            : "border-[#EDE9E6] focus-within:border-[#FF5A5F] focus-within:ring-[#FF5A5F]/10"
        }`}
      >
        <span className="text-[#6B7280] transition group-focus-within:text-[#FF5A5F]">{icon}</span>

        <input
          type={type}
          placeholder={placeholder}
          {...props}
          className="h-full flex-1 bg-transparent text-sm text-[#242424] outline-none placeholder:text-[#9CA3AF]"
        />
      </div>

      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

function PasswordField({ placeholder, showPassword, setShowPassword, error, ...props }) {
  return (
    <div>
      <div
        className={`group flex h-11 items-center gap-3 rounded-xl border bg-white px-4 transition focus-within:ring-4 ${
          error
            ? "border-red-500 focus-within:ring-red-500/10"
            : "border-[#EDE9E6] focus-within:border-[#FF5A5F] focus-within:ring-[#FF5A5F]/10"
        }`}
      >
        <LockKeyhole
          size={20}
          className="text-[#6B7280] transition group-focus-within:text-[#FF5A5F]"
        />

        <input
          type={showPassword ? "text" : "password"}
          placeholder={placeholder}
          {...props}
          className="h-full flex-1 bg-transparent text-sm text-[#242424] outline-none placeholder:text-[#9CA3AF]"
        />

        <button
          type="button"
          onClick={() => setShowPassword((previous) => !previous)}
          className="text-[#6B7280]"
        >
          {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>

      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
