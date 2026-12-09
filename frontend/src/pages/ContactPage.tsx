import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { isValidEmail, isValidIndianPhone } from '../utils/format';
import { useMarketplace } from '../context/MarketplaceContext';

export const ContactPage: React.FC = () => {
  const { pushToast } = useMarketplace();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [topic, setTopic] = useState('Buying Consultation');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Please enter your full name.';
    if (!isValidEmail(email)) nextErrors.email = 'Please enter a valid email address.';
    if (!isValidIndianPhone(phone))
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (message.trim().length < 15)
      nextErrors.message = 'Please share a few details (minimum 15 characters).';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitted(true);
    pushToast({
      title: 'Advisory Request Received',
      description: `Our ${city} specialist will reach out within 2 business hours.`,
      tone: 'success',
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
          Concierge & Advisory
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#202321] sm:text-4xl">
          Speak with a STAYNEST Specialist
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#5A5F5B] sm:text-base">
          Whether you are evaluating a home purchase, onboarding a luxury residence, or verifying RERA compliance, our regional desks are ready to assist.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Office Cards */}
        <div className="space-y-5 lg:col-span-5">
          {[
            {
              city: 'Mumbai — Flagship Studio',
              address: '4th Floor, Maker Maxity, Bandra Kurla Complex, Mumbai 400051',
              phone: '+91 22 4890 3100',
              email: 'mumbai@staynest.in',
            },
            {
              city: 'Bengaluru — Indiranagar Desk',
              address: '100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
              phone: '+91 80 4120 7740',
              email: 'bengaluru@staynest.in',
            },
            {
              city: 'New Delhi — Lutyens Advisory',
              address: 'Poorvi Marg, Vasant Vihar, New Delhi 110057',
              phone: '+91 11 4950 8820',
              email: 'delhi@staynest.in',
            },
          ].map((office) => (
            <div
              key={office.city}
              className="rounded-2xl border border-[#E5E0D5] bg-white p-6"
            >
              <h2 className="text-base font-bold text-[#202321]">{office.city}</h2>
              <div className="mt-3 space-y-2 text-xs text-[#5A5F5B]">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#315C49]" />
                  <span>{office.address}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-[#315C49]" />
                  <span>{office.phone}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-[#315C49]" />
                  <span>{office.email}</span>
                </p>
              </div>
            </div>
          ))}

          <div className="flex items-center gap-3 rounded-2xl bg-[#E8EFEA] p-5 text-xs text-[#202321]">
            <Clock className="h-5 w-5 shrink-0 text-[#315C49]" />
            <span>
              Advisory Hours: <strong>Monday – Sunday, 9:30 AM to 7:30 PM IST</strong>
            </span>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-[#E5E0D5] bg-white p-6 sm:p-10">
            {submitted ? (
              <div className="py-10 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E8EFEA] text-[#315C49]">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-2xl font-bold text-[#202321]">
                  Thank you, {name}.
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#5A5F5B]">
                  Your inquiry regarding <strong>{topic}</strong> in <strong>{city}</strong> has been logged. Our advisory desk will contact you shortly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setEmail('');
                    setPhone('');
                    setMessage('');
                  }}
                  className="mt-6 rounded-full bg-[#315C49] px-6 py-2.5 text-sm font-semibold text-white"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <h2 className="text-xl font-bold text-[#202321]">Send Us a Message</h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Meera Kapoor"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                    />
                    {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="meera@domain.in"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                    />
                    {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98201 44510"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                    />
                    {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      City Desk
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                    >
                      {['Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      Inquiry Topic
                    </label>
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                    >
                      <option>Buying Consultation</option>
                      <option>List a Property</option>
                      <option>Agent Partnership</option>
                      <option>Legal & RERA Verification</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202321]">
                    How can we help?
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us about your preferred neighborhoods, timeline, or property details..."
                    className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-3 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                  />
                  {errors.message && (
                    <p className="mt-1 text-xs text-red-600">{errors.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full rounded-full bg-[#315C49] py-3.5 text-sm font-semibold text-white transition hover:bg-[#264839]"
                >
                  Submit Advisory Request
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
