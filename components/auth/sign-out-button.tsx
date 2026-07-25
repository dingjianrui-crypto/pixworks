"use client";

import { LogOut } from "lucide-react";
import { signOut } from "next-auth/react";

import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <Button
      aria-label="Sign out"
      onClick={() => signOut({ callbackUrl: "/" })}
      size="icon"
      type="button"
      variant="ghost"
    >
      <LogOut className="size-4" aria-hidden="true" />
    </Button>
  );
}
