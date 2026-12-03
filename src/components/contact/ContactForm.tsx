import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/components/common/tsx/ConsentStore";

export interface ContactFormStrings {
  name: string;
  namePlaceholder: string;
  email: string;
  emailPlaceholder: string;
  message: string;
  messagePlaceholder: string;
  submit: string;
  sentTitle: string;
  sentBody: string;
  writeAnother: string;
  emailDirect: string;
  /** Mail subject; "{name}" is replaced with the sender's name. */
  subject: string;
  /** Stands in for an empty name in the subject. */
  someone: string;
}

interface Props {
  email: string;
  strings: ContactFormStrings;
}

/**
 * The enquiry form. There is no backend, so the honest thing is to hand the
 * draft to the visitor's mail client rather than claim a delivery that never
 * happened.
 */
export function ContactForm({ email: to, strings: t }: Props) {
  const [submitted, setSubmitted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  // Set by a user action only, so nothing takes focus on hydration.
  const moved = useRef(false);

  // The form and the panel replace each other, so the focused control is gone
  // after either action: without this, focus would fall to <body> and a
  // keyboard user restart from the top of the page. The panel takes it after a
  // submit (it is also announced, role="status"), the first field after
  // "Write another".
  useEffect(() => {
    if (!moved.current) return;
    if (submitted) panelRef.current?.focus();
    else nameRef.current?.focus();
  }, [submitted]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();

    const subject = encodeURIComponent(t.subject.replace("{name}", name || t.someone));
    const body = encodeURIComponent(`${message}\n\n— ${name}${email ? ` (${email})` : ""}`);
    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;

    // The one event worth having: pageviews cannot tell you whether anyone
    // tried to make contact. No-ops without consent, and the field values are
    // deliberately not sent -- only that a submit happened.
    trackEvent("contact_submit", { has_email: Boolean(email) });
    moved.current = true;
    setSubmitted(true);
  };

  if (submitted) {
    return (
      // Announced, so a screen-reader user learns what happened.
      <div role="status" className="contact-sent" tabIndex={-1} ref={panelRef}>
        <p className="contact-sent-title">{t.sentTitle}</p>
        <p className="contact-sent-body">{t.sentBody}</p>
        <div className="contact-sent-actions">
          <button type="button" className="btn-line" onClick={() => {
              moved.current = true;
              setSubmitted(false);
            }}>
            {t.writeAnother}
          </button>
          <a className="btn-line" href={`mailto:${to}`}>
            {t.emailDirect}
          </a>
        </div>
      </div>
    );
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <div className="field-row">
        <div className="field">
          <label htmlFor="contact-name">{t.name}</label>
          <input ref={nameRef} id="contact-name" name="name" type="text" required autoComplete="name" placeholder={t.namePlaceholder} />
        </div>
        <div className="field">
          <label htmlFor="contact-email">{t.email}</label>
          <input id="contact-email" name="email" type="email" required autoComplete="email" placeholder={t.emailPlaceholder} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="contact-message">{t.message}</label>
        <textarea id="contact-message" name="message" required rows={6} placeholder={t.messagePlaceholder} />
      </div>
      <button type="submit" className="btn-pill btn-pill-block">
        {t.submit}
      </button>
    </form>
  );
}
