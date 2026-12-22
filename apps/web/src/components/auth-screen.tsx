"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { gql } from "@apollo/client";
import type { TypedDocumentNode } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import GoogleIcon from "@mui/icons-material/Google";
import HCaptcha from "@hcaptcha/react-hcaptcha";
import { AuthField } from "@/components/auth-field";
import { AuthHero } from "@/components/auth-hero";
import { Link, useRouter } from "@/i18n/navigation";
import type { MemberLang } from "@/lib/graphql/clinics";
import { memberLangFor } from "@/lib/member-lang";
import { useRouter as usePlainRouter } from "@/lib/plain-navigation";

type SignupRole = "PATIENT" | "CLINIC";
type MemberType = "PATIENT" | "CLINIC" | "ADMIN";
type AuthMember = { _id: string; memberEmail: string; memberNick: string; memberType: MemberType; memberImage?: string | null; accessToken: string };

const LOGIN: TypedDocumentNode<
  { login: AuthMember },
  { input: { memberEmail: string; memberPassword: string; captchaToken?: string } }
> = gql`
  mutation Login($input: LoginInput!) {
    login(input: $input) { _id memberEmail memberNick memberType memberImage accessToken }
  }
`;

const SIGNUP: TypedDocumentNode<{ signup: AuthMember }, { input: { memberEmail: string; memberPassword: string; memberNick: string; memberPhone: string; memberType: SignupRole; memberLang: MemberLang } }> = gql`
  mutation Signup($input: MemberInput!) {
    signup(input: $input) { _id memberEmail memberNick memberType memberImage accessToken }
  }
`;

export function AuthScreen({ mode }: { mode: "login" | "signup" }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter(); // in-scope targets only: /login, /signup
  const plainRouter = usePlainRouter(); // out-of-scope targets: /admin, /dashboard/*
  const [activeMode, setActiveMode] = useState(mode);
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSignup = activeMode === "signup";
  const [role, setRole] = useState<SignupRole | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState("");
  const [needsCaptcha, setNeedsCaptcha] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [login, loginState] = useMutation(LOGIN);
  const [signup, signupState] = useMutation(SIGNUP);
  const loading = loginState.loading || signupState.loading;
  const error = loginState.error ?? signupState.error;

  useEffect(() => {
    return () => {
      if (navigationTimer.current) clearTimeout(navigationTimer.current);
    };
  }, []);

  const changeMode = (nextMode: "login" | "signup") => {
    if (nextMode === activeMode) return;
    if (navigationTimer.current) clearTimeout(navigationTimer.current);
    setActiveMode(nextMode);
    navigationTimer.current = setTimeout(() => {
      router.push(`/${nextMode}`);
    }, 700);
  };

  const finishAuth = (member: AuthMember) => {
    localStorage.setItem("accessToken", member.accessToken);
    localStorage.setItem("memberType", member.memberType);
    localStorage.setItem("memberEmail", member.memberEmail);
    localStorage.setItem("memberNick", member.memberNick);
    if (member.memberImage) {
      localStorage.setItem("memberImage", member.memberImage);
    } else {
      localStorage.removeItem("memberImage");
    }
    window.dispatchEvent(new Event("storage"));
    if (member.memberType === "ADMIN") plainRouter.push("/admin");
    else if (member.memberType === "CLINIC") plainRouter.push("/dashboard/clinic");
    else plainRouter.push("/dashboard/patient");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    try {
      if (isSignup) {
        if (!role) {
          setFormError("Please select whether you are a patient or a clinic.");
          return;
        }
        if (password !== confirmPassword) {
          setFormError("Passwords do not match. Please try again.");
          return;
        }
        const { data } = await signup({ variables: { input: { memberEmail: email, memberPassword: password, memberNick: nickname, memberPhone: phone, memberType: role, memberLang: memberLangFor(locale) } } });
        if (data) finishAuth(data.signup);
      } else {
        const { data } = await login({
          variables: {
            input: {
              memberEmail: email,
              memberPassword: password,
              captchaToken: captchaToken ?? undefined,
            },
          },
        });
        if (data) finishAuth(data.login);
      }
    } catch (err) {
      // Apollo Client 4 dropped `graphQLErrors` off a generic ApolloError —
      // GraphQL-layer errors now arrive as a CombinedGraphQLErrors instance
      // with an `errors` array, each carrying its own `extensions`.
      if (CombinedGraphQLErrors.is(err)) {
        const requiresCaptcha = err.errors[0]?.extensions?.requiresCaptcha === true;
        if (requiresCaptcha) {
          setNeedsCaptcha(true);
          setCaptchaToken(null); // stale token (if any) is no longer valid
        }
      }
      /* Apollo error message renders below via loginState.error/signupState.error. */
    }
  };

  return <main className="grid min-h-screen overflow-hidden bg-white lg:relative lg:block lg:h-screen">
      <AuthHero className={`lg:absolute lg:inset-y-0 lg:min-h-screen lg:w-[60%] lg:transition-[left] lg:duration-700 lg:ease-in-out ${isSignup ? "lg:left-0" : "lg:left-[40%]"}`} />

    <section className={`flex items-center justify-center bg-white px-6 py-10 sm:px-10 lg:absolute lg:inset-y-0 lg:w-[40%] lg:overflow-y-auto lg:px-12 lg:transition-[left] lg:duration-700 lg:ease-in-out ${isSignup ? "lg:left-[60%]" : "lg:left-0"}`}><div className="w-full max-w-[510px]">
      <nav className="mb-10 grid grid-cols-2 rounded-xl bg-brand-cream p-1"><button type="button" onClick={() => changeMode("login")} aria-pressed={!isSignup} className={`flex min-h-12 items-center justify-center rounded-lg text-sm font-semibold ${!isSignup ? "bg-white text-brand-teal-900 shadow-sm" : "text-brand-muted"}`}>Log in</button><button type="button" onClick={() => changeMode("signup")} aria-pressed={isSignup} className={`flex min-h-12 items-center justify-center rounded-lg text-sm font-semibold ${isSignup ? "bg-white text-brand-teal-900 shadow-sm" : "text-brand-muted"}`}>Sign up</button></nav>
      <h2 className="font-serif text-[30px] font-semibold text-brand-teal-900">{isSignup ? t("signup.title") : t("login.title")}</h2>
      <p className="mt-2 text-sm text-brand-muted">{isSignup ? "Start comparing clinics in minutes." : "Log in to continue your MediBridge journey."}</p>

      {isSignup && (
        <div className={`mt-7 flex transition-[gap] duration-700 ease-in-out ${role ? "gap-0" : "gap-4"}`}>
          <div className={`min-w-0 basis-0 overflow-hidden transition-[flex-grow,opacity,transform] duration-700 ease-in-out ${!role || role === "PATIENT" ? "grow scale-100 opacity-100" : "pointer-events-none grow-0 scale-90 opacity-0"}`}>
            <RoleButton active={role === "PATIENT"} onClick={() => setRole(role === "PATIENT" ? null : "PATIENT")} icon="🧑" label={t("signup.rolePatient")} />
          </div>
          <div className={`min-w-0 basis-0 overflow-hidden transition-[flex-grow,opacity,transform] duration-700 ease-in-out ${!role || role === "CLINIC" ? "grow scale-100 opacity-100" : "pointer-events-none grow-0 scale-90 opacity-0"}`}>
            <RoleButton active={role === "CLINIC"} onClick={() => setRole(role === "CLINIC" ? null : "CLINIC")} icon="🏥" label={t("signup.roleClinic")} />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} autoComplete={isSignup ? "off" : "on"} className="mt-7 space-y-5">
        {isSignup && <div className="grid gap-4 sm:grid-cols-2"><AuthField label={t("signup.nickLabel")} value={nickname} onChange={setNickname} placeholder="Your name" autoComplete="nickname" /><AuthField label={t("signup.phoneLabel")} value={phone} onChange={setPhone} placeholder="+82 10 0000 0000" autoComplete="tel" type="tel" /></div>}
        <AuthField label={t("emailLabel")} value={email} onChange={setEmail} placeholder="you@example.com" autoComplete="email" type="email" />
        <AuthField label={t("passwordLabel")} value={password} onChange={setPassword} placeholder="••••••••" autoComplete={isSignup ? "off" : "current-password"} type="password" minLength={6} />
        {isSignup && <AuthField label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} placeholder="••••••••" autoComplete="off" type="password" minLength={6} />}
        {!isSignup && <div className="flex items-center justify-between text-xs text-brand-muted"><label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-teal-700" />Remember me</label><Link href="/forgot-password" className="font-semibold text-brand-teal-700 hover:underline">{t("login.forgot")}</Link></div>}
        {!isSignup && needsCaptcha && (
          <div>
            <HCaptcha
              sitekey={process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY!}
              onVerify={(token) => setCaptchaToken(token)}
              onExpire={() => setCaptchaToken(null)}
            />
          </div>
        )}
        {(formError || error) && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError || error?.message}</p>}
        <button disabled={loading || (needsCaptcha && !captchaToken)} className="min-h-[52px] w-full rounded-xl bg-brand-teal-700 text-sm font-bold text-white transition hover:bg-brand-teal-900 disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Please wait..." : isSignup ? t("signup.submit") : t("login.submit")}</button>
      </form>
      <div className="my-6 flex items-center gap-3 text-xs text-brand-muted before:h-px before:flex-1 before:bg-brand-line after:h-px after:flex-1 after:bg-brand-line"><span>or continue with</span></div>
      <button type="button" className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-brand-line text-sm font-semibold text-brand-ink transition hover:border-brand-teal-500 hover:bg-brand-cream/60">
        <GoogleIcon sx={{ color: "#4285f4", fontSize: 22 }} />
        Continue with Google
      </button>
    </div></section>
  </main>;
}

function RoleButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: string; label: string }) {
  return <button type="button" onClick={onClick} className={`flex min-h-[82px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition ${active ? "border-brand-teal-700 bg-brand-teal-100 text-brand-teal-700" : "border-brand-line text-brand-ink hover:border-brand-teal-500"}`}><span className="text-xl">{icon}</span>{label}</button>;
}
