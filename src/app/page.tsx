import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarCheck, HeartHandshake, Megaphone } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ChurchFooter } from "@/components/church/church-footer";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/session";

const FEATURES = [
  {
    icon: CalendarCheck,
    title: "Check in with a scan",
    body: "Scan the QR code at the entrance and tap once. No forms, no queues.",
  },
  {
    icon: Megaphone,
    title: "Know what's happening",
    body: "Weekly flyers, programme updates and announcements, all in one place.",
  },
  {
    icon: HeartHandshake,
    title: "Stay connected",
    body: "New here? Our welcome team will reach out at a time that suits you.",
  },
];

async function SessionActions() {
  const user = await getSessionUser();
  if (user) {
    return (
      <Button asChild size="lg">
        <Link href="/home">
          Continue as {user.firstName}
          <ArrowRight data-icon="inline-end" aria-hidden />
        </Link>
      </Button>
    );
  }
  return <GuestActions />;
}

function GuestActions() {
  return (
    <>
      <Button asChild size="lg">
        <Link href="/register">Become family</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link href="/sign-in">Sign in</Link>
      </Button>
    </>
  );
}

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col bg-card">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <Link href="/sign-in" className="text-sm font-semibold text-brand hover:underline">
          Sign in
        </Link>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-5 pt-10 pb-16 sm:px-8 sm:pt-16 lg:pt-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.16em] text-brand uppercase">Member app</p>
            <h1 className="mt-4 font-heading text-[2.4rem] leading-[1.08] font-semibold tracking-tight text-brand-navy sm:text-6xl">
              Dominion City
              <br />
              Ado Road
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
              Your church, in your pocket. Check in to services, keep up with church life and stay connected with the
              family.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Suspense fallback={<GuestActions />}>
                <SessionActions />
              </Suspense>
            </div>
          </div>
        </section>

        <section className="border-t bg-background">
          <div className="mx-auto grid max-w-6xl gap-px px-5 py-12 sm:grid-cols-3 sm:gap-8 sm:px-8 sm:py-16">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="py-4 sm:py-0">
                <span className="inline-flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h2 className="mt-4 font-semibold text-brand-navy">{title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <ChurchFooter note="Your information is used only for church attendance and member care." />
    </div>
  );
}
