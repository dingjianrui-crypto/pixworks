"use client";

import { LogIn } from "lucide-react";
import { signIn } from "next-auth/react";

import { Button } from "@/components/ui/button";

export function SignInButton({
  callbackUrl = "/",
  label = "Sign in with Google",
  className,
}: {
  callbackUrl?: string;
  label?: string;
  className?: string;
}) {
  return (
    <Button
      className={className}
      onClick={() => signIn("google", { callbackUrl })}
      type="button"
    >
      <LogIn className="size-4" aria-hidden="true" />
      {label}
    </Button>
  );
}
