import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { Spinner } from "@/components/LoadingState";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";

const schema = z
  .object({
    display_name: z
      .string()
      .trim()
      .min(2, "Tell us what to call you")
      .max(80, "Name is too long"),
    email: z.string().trim().min(1, "Email is required").email("Enter a valid email"),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128, "Password is too long"),
    confirm_password: z.string().min(1, "Confirm your password"),
  })
  .refine((values) => values.password === values.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

type FormValues = z.infer<typeof schema>;

export function RegisterPage() {
  const { user, loading, register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      display_name: "",
      email: "",
      password: "",
      confirm_password: "",
    },
  });

  if (!loading && user) return <Navigate to="/" replace />;

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await registerUser(values.email, values.password, values.display_name);
      navigate("/", { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : "Could not create your account. Please try again.",
      );
    }
  });

  return (
    <AuthShell>
      <div>
        <p className="eyebrow">Start your log</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-ink">
          Create your account
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-ink-muted">
          A private training record that gets smarter with every saved session.
        </p>

        <form className="mt-7 space-y-3.5" onSubmit={(event) => void submit(event)} noValidate>
          <div>
            <label htmlFor="display_name" className="field-label">
              Display name
            </label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                id="display_name"
                type="text"
                autoComplete="name"
                placeholder="How should we greet you?"
                className={cn("input-field pl-9", errors.display_name && "border-danger/60")}
                {...register("display_name")}
              />
            </div>
            {errors.display_name && (
              <p className="field-error">{errors.display_name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="email" className="field-label">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className={cn("input-field pl-9", errors.email && "border-danger/60")}
                {...register("email")}
              />
            </div>
            {errors.email && <p className="field-error">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className={cn(
                  "input-field pl-9 pr-10",
                  errors.password && "border-danger/60",
                )}
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-faint transition hover:bg-white/5 hover:text-ink"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p className="field-error">{errors.password.message}</p>}
          </div>

          <div>
            <label htmlFor="confirm_password" className="field-label">
              Confirm password
            </label>
            <input
              id="confirm_password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Repeat your password"
              className={cn(
                "input-field",
                errors.confirm_password && "border-danger/60",
              )}
              {...register("confirm_password")}
            />
            {errors.confirm_password && (
              <p className="field-error">{errors.confirm_password.message}</p>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/[0.07] px-3 py-2.5 text-xs leading-5 text-danger"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {formError}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary w-full"
            disabled={isSubmitting || loading}
          >
            {isSubmitting ? <Spinner /> : null}
            Create account
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-ink-muted">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium text-accent transition hover:text-accent-bright"
          >
            Log in
          </Link>
        </p>
        <p className="mt-5 text-center text-[10px] leading-5 text-ink-faint">
          By creating an account you keep ownership of every workout you record.
        </p>
      </div>
    </AuthShell>
  );
}
