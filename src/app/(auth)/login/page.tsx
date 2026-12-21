import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  const { confirmed } = await searchParams;
  return (
    <AuthShell>
      {confirmed && (
        <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-sm text-emerald-800">Your email is confirmed. Sign in to continue.</p>
        </div>
      )}
      <LoginForm />
    </AuthShell>
  );
}
