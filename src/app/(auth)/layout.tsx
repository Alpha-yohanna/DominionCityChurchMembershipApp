import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarCheck, Megaphone, HeartHandshake } from "lucide-react";
import { Logo } from "@/components/brand/logo";

const POINTS = [
  { icon: CalendarCheck, text: "Check in to services in seconds with the QR code at the entrance." },
  { icon: Megaphone, text: "See this week's announcements and programme flyers." },
  { icon: HeartHandshake, text: "Stay connected with the Ado Road family." },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-navy p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-[28rem] rounded-full border border-white/[0.07]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 size-[18rem] rounded-full border border-white/[0.07]"
        />
        <Link href="/" className="relative w-fit">
          <Logo tone="light" />
        </Link>
        <div className="relative max-w-md">
          <h2 className="font-heading text-4xl leading-tight font-semibold text-white">Welcome home.</h2>
          <p className="mt-4 text-[0.95rem] leading-relaxed text-white/75">
            The Dominion City Ado Road member app keeps church life simple — from Sunday check-in to staying in the loop
            all week.
          </p>
          <ul className="mt-10 space-y-5">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3.5 text-sm text-white/85">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="pt-1.5">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">Dominion City · Ado Road</p>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-8 lg:justify-center lg:px-16">
        <Link href="/" className="mb-8 w-fit lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto w-full max-w-[26rem]">{children}</div>
      </main>
    </div>
  );
}
