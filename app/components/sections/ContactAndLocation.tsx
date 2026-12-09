/**
 * Clinic hours, direct phone/email contact cards, street address,
 * and embedded Google Maps frame sourced from `app/lib/site.ts`.
 */
import { ArrowUpRight } from "lucide-react";
import { CLINIC } from "../../lib/site";

export default function ContactAndLocation() {
  return (
    <section id="contact" className="py-20 lg:py-28">
      <div className="mx-auto max-w-5xl px-5 lg:px-6">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Visit Us
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold text-ink sm:text-4xl">
            Easy to reach in Dharmapuri.
          </h2>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          <div className="grid gap-4 lg:col-span-5">
            <div className="liquid-glass rounded-3xl p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Hours
              </p>
              <dl className="mt-3.5 space-y-2 text-sm">
                {CLINIC.hours.map((h) => (
                  <div key={h.days} className="flex justify-between gap-4">
                    <dt className="text-ink-soft">{h.days}</dt>
                    <dd className="font-medium text-ink">{h.time}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="liquid-glass rounded-3xl p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Contact
              </p>
              <ul className="mt-3.5 space-y-2 text-sm">
                <li>
                  <a href={CLINIC.phonePrimaryHref} className="font-medium text-ink hover:text-accent">
                    {CLINIC.phonePrimary}
                  </a>
                </li>
                <li>
                  <a href={CLINIC.phoneSecondaryHref} className="text-ink-soft hover:text-accent">
                    {CLINIC.phoneSecondary} (Urgent line)
                  </a>
                </li>
                <li>
                  <a href={CLINIC.emailHref} className="text-ink-soft hover:text-accent">
                    {CLINIC.email}
                  </a>
                </li>
              </ul>
            </div>

            <div className="liquid-glass rounded-3xl p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Address
              </p>
              <p className="mt-3.5 text-sm leading-relaxed text-ink">
                {CLINIC.addressLine1}
                <br />
                {CLINIC.addressLine2}
              </p>
              <a
                href={CLINIC.mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3.5 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
              >
                Open in Maps <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="liquid-glass h-72 overflow-hidden rounded-3xl p-2 sm:h-96 lg:col-span-7 lg:h-full lg:min-h-88">
            <iframe
              title="Dental Clinic location map"
              src={CLINIC.mapsEmbed}
              className="h-full w-full rounded-[1.25rem] border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
