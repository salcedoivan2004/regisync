import type { Metadata } from "next";
import { Banknote, FileCheck2, ShieldCheck, Settings2, ArrowRight } from "lucide-react";
import { signIn } from "../actions";
import { Mark, Wordmark } from "@/components/brand";
import { ROLE_META } from "@/lib/roles";
import type { Role } from "@/lib/types";

export const metadata: Metadata = { title: "Sign in" };

const ROLE_CARDS: { role: Role; icon: React.ReactNode; blurb: string }[] = [
  { role: "registrar", icon: <FileCheck2 size={18} />, blurb: "Prepare, print, verify, certify and release documents." },
  { role: "cashier", icon: <Banknote size={18} />, blurb: "Verify simulated payments, issue receipts and reconcile." },
  { role: "supervisor", icon: <ShieldCheck size={18} />, blurb: "Cross-office summaries, reprint authorization, QC analytics." },
  { role: "admin", icon: <Settings2 size={18} />, blurb: "Document catalog, capacity configuration and demo data." },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.1fr_1fr]">
      <section>
        <div className="flex items-center gap-3">
          <Mark size={36} />
          <Wordmark />
        </div>
        <h1 className="display mt-10 text-[44px] leading-[1.02] text-ink sm:text-[64px]">
          Document fulfillment,
          <br />
          <span className="italic text-accent">in sync</span> from request
          <br />
          to release.
        </h1>
        <p className="mt-6 max-w-[520px] text-[15px] leading-relaxed text-ink-2">
          A proposed extension to the existing Online Document Request System that integrates registrar and cashier operations, automated
          printing, quality assurance and statistical quality control — for the Registration Services Office, Alangilan Campus.
        </p>
        <div className="mt-8 flex flex-wrap gap-2 text-[11.5px] text-ink-3">
          <span className="glass rounded-full px-3 py-1.5">Academic prototype · IE 424</span>
          <span className="glass rounded-full px-3 py-1.5">Synthetic data only</span>
          <span className="glass rounded-full px-3 py-1.5">No real payments</span>
        </div>
      </section>

      <section className="glass-strong rounded-3xl p-6 sm:p-8">
        <div className="eyebrow">Demonstration sign-in</div>
        <h2 className="mt-1 text-[20px] font-semibold tracking-[-0.01em]">Choose a role</h2>
        <p className="mt-1 text-[12.5px] text-ink-3">
          Roles are enforced on the server. Each role sees only the modules and actions it is authorized for.
        </p>
        {sp.error && <p className="mt-3 rounded-xl bg-rose-soft px-3 py-2 text-[12.5px] text-rose">Please choose a valid role.</p>}
        <div className="mt-5 grid gap-2.5">
          {ROLE_CARDS.map((c) => (
            <form key={c.role} action={signIn}>
              <input type="hidden" name="role" value={c.role} />
              <input type="hidden" name="next" value={sp.next ?? ""} />
              <button
                type="submit"
                className="focus-ring group flex w-full items-center gap-4 rounded-2xl border border-line bg-glass p-4 text-left transition-all hover:-translate-y-px hover:border-line-strong hover:bg-glass-strong"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--ink)] text-[var(--bg)]">{c.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-ink">{ROLE_META[c.role].label}</span>
                  <span className="block text-[12px] text-ink-3">{c.blurb}</span>
                  <span className="mt-0.5 block text-[11px] text-ink-4">{ROLE_META[c.role].persona} · {ROLE_META[c.role].office}</span>
                </span>
                <ArrowRight size={16} className="text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
              </button>
            </form>
          ))}
        </div>
        <p className="mt-5 text-[11px] leading-relaxed text-ink-4">
          Not an official Batangas State University system. Personnel names, student identifiers, amounts and documents are fictional.
        </p>
      </section>
    </main>
  );
}
