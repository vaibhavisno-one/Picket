import Link from "next/link";

const steps = [
  ["01", "Install the GitHub App", "Select only a test repository that uses a supported SDK — OpenAI, Anthropic, or Google Gemini today."],
  ["02", "Let Picket index it", "Picket scans the default branch and keeps the call-site index current when you push changes."],
  ["03", "Review the first result", "Every beta delivery is notify-only by default. Review the evidence and proposed patch in GitHub before changing your code."],
];

export default function BetaPage() {
  const installUrl = process.env.NEXT_PUBLIC_GITHUB_APP_INSTALL_URL;

  return (
    <main className="min-h-screen bg-[#120f17] px-6 py-16 text-[#f6f4f8] sm:py-24">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm text-[#9d95a8] hover:text-white">← Back to Picket</Link>
        <p className="mt-12 text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Private beta</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">Your first Picket scan</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[#bcb6c4]">Picket watches the SDKs and packages your repository depends on and reports a matching upstream breaking change in GitHub. Start with one non-critical repository while we learn from the first cohort.</p>

        <div className="mt-10 grid gap-3">
          {steps.map(([number, title, description]) => (
            <div key={number} className="grid gap-3 rounded-2xl border border-[#36313c] bg-[#1b1820] p-5 sm:grid-cols-[48px_180px_1fr] sm:items-start">
              <span className="text-xs font-semibold tracking-widest text-[#9d95a8]">{number}</span>
              <h2 className="font-medium text-white">{title}</h2>
              <p className="text-sm leading-6 text-[#bcb6c4]">{description}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-2xl border border-[#d6b8fc]/25 bg-[#d6b8fc]/[0.05] p-6">
          <h2 className="font-medium text-white">Ready to connect a repository?</h2>
          {installUrl ? (
            <a href={installUrl} className="btn-primary mt-4 px-5 py-3 text-sm">Install the GitHub App →</a>
          ) : (
            <p className="mt-3 text-sm leading-6 text-[#bcb6c4]">Your operator will send the GitHub App installation link after approving your beta request.</p>
          )}
          <p className="mt-4 text-xs leading-5 text-[#9d95a8]">Need help? <a href="mailto:hello@picket.dev?subject=Picket%20beta%20setup" className="text-[#d9d3e0] underline underline-offset-2 hover:text-white">Contact the Picket team.</a></p>
        </div>

        <p className="mt-8 text-xs leading-5 text-[#7f7789]">Picket does not silently merge changes. Read the <Link href="/privacy" className="text-[#bcb6c4] underline underline-offset-2 hover:text-white">privacy note</Link> before installing.</p>
      </div>
    </main>
  );
}
