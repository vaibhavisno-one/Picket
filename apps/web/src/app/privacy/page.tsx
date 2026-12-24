import Link from "next/link";

const sections = [
  {
    title: "What beta access includes",
    body: "Picket is currently a small, invite-only beta. We manually approve requests so we can help with installation and investigate results with each early team.",
  },
  {
    title: "GitHub access",
    body: "The GitHub App is installed only on repositories selected by your team. It reads repository metadata, manifests, source files, and push events needed to index usage of configured SDKs and packages. Notify-only is the default; proposed changes remain for human review.",
  },
  {
    title: "Code and model providers",
    body: "Picket stores indexed call-site metadata and context in its Postgres database so it can match later SDK or package changes. When LLM-assisted classification, generation, or validation is enabled, the relevant change evidence and code context may be sent to the configured model provider. Do not connect repositories containing data you are not authorized to process.",
  },
  {
    title: "Retention and deletion",
    body: "During beta, we retain request records, audit events, scan results, and proposed deliveries to support debugging and product feedback. Email hello@picket.dev to request removal of your beta request or connected repository data.",
  },
  {
    title: "Questions",
    body: "This page describes the current beta handling in plain language. Contact us before installing if your organization needs a security questionnaire, a retention commitment, or a self-hosted deployment.",
  },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#120f17] px-6 py-16 text-[#f6f4f8] sm:py-24">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm text-[#9d95a8] hover:text-white">← Back to Picket</Link>
        <p className="mt-12 text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Private beta</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">Privacy and access</h1>
        <p className="mt-4 text-base leading-7 text-[#bcb6c4]">How Picket handles beta requests, repository access, and the code context required to detect SDK changes.</p>
        <div className="mt-12 space-y-8">
          {sections.map((section) => (
            <section key={section.title} className="border-t border-[#2b2634] pt-6">
              <h2 className="text-lg font-medium text-white">{section.title}</h2>
              <p className="mt-2 text-sm leading-7 text-[#bcb6c4]">{section.body}</p>
            </section>
          ))}
        </div>
        <a href="mailto:hello@picket.dev" className="btn-primary mt-12 px-5 py-3 text-sm">Contact Picket</a>
      </div>
    </main>
  );
}
