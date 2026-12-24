import type { Metadata } from "next";
import Link from "next/link";
import { LogInForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Sign in" };

export default function LogIn() {
  return (
    <main id="main" tabIndex={-1} className="wrap narrow stack">
      <p className="brand"><Link href="/">SautiBiz</Link></p>
      <h1>Sign in to your shop</h1>
      <LogInForm />
      <p>New here? <Link href="/signup">Create your shop</Link></p>
    </main>
  );
}
