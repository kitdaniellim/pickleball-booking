const faqs = [
  {
    q: "How do I pay?",
    a: "Pay at the court when you arrive. GCash and card are coming; for now your booking is held under your name and phone.",
  },
  {
    q: "What should I bring?",
    a: "Your own paddle, court shoes and water. Balls are provided. Bring a towel if you run hot.",
  },
  {
    q: "Can I cancel?",
    a: "Yes. Cancel from My bookings up to 2 hours before your slot and the hour goes back on the schedule. Closer than that, message the court.",
  },
];

export function Faq() {
  return (
    <section className="bg-paper-2 px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-3xl">
        <h2 className="font-display text-[clamp(2.6rem,9vw,5rem)] font-bold uppercase leading-[0.9] tracking-tight">Questions</h2>
        <div data-ball-anchor className="mt-8 divide-y divide-line rounded-[1.25rem] bg-paper ring-1 ring-line">
          {faqs.map((f) => (
            <details key={f.q} className="group px-5">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-display text-2xl font-semibold uppercase tracking-wide [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden className="text-3xl leading-none text-court transition-transform duration-200 group-open:rotate-45">+</span>
              </summary>
              <p className="pb-5 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
