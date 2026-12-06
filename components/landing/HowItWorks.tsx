const steps = [
  { n: "01", title: "Pick a time", body: "Choose a day and an hour. Open slots show up right away." },
  { n: "02", title: "Show up", body: "Bring your paddle and your people. The court is yours for the hour." },
  { n: "03", title: "Pay at the court", body: "Cash on site for now. GCash and card are coming." },
];

export function HowItWorks() {
  return (
    <section className="bg-paper px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">How it works</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} data-ball-anchor className="rounded-[1.25rem] bg-ink p-6 text-paper">
              <span className="font-display text-5xl font-bold leading-none text-optic">{s.n}</span>
              <p className="mt-4 font-display text-3xl font-semibold uppercase leading-none tracking-wide">{s.title}</p>
              <p className="mt-2 text-paper/75">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
