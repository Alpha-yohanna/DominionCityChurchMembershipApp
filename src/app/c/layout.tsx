import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function CheckInLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex justify-center border-b bg-card px-4 py-3">
        <Link href="/" aria-label="Dominion City Ado Road home">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6 sm:py-10">{children}</main>
    </div>
  );
}
