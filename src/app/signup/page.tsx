import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Create your shop" };

export default function SignUp() {
  return (
    <main id="main" tabIndex={-1} className="wrap narrow stack">
      <p className="brand"><Link href="/">SautiBiz</Link></p>
      <h1>Create your shop</h1>
      <SignUpForm />
      <p>Already have a shop? <Link href="/login">Sign in</Link></p>
    </main>
  );
}
