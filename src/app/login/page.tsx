import AuthForm from "@/components/auth-form";

export default async function Login({ searchParams }: { searchParams: Promise<{ confirmation?: string }> }) {
  return <AuthForm confirmationFailed={(await searchParams).confirmation === "failed"} />;
}
