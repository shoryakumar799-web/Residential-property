import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Building2, FileCheck2, ShieldCheck, Users } from 'lucide-react';
import { FIXTURE_ABOUT_IMAGE } from '../data/fixtures';
import { SafeImage } from '../components/StateViews';

export const AboutPage: React.FC = () => {
  return (
    <div>
      {/* Editorial Header */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
              Our Philosophy
            </p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight text-[#202321] sm:text-5xl leading-[1.1]">
              Restoring trust and calm to Indian residential real estate.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#5A5F5B]">
              STAYNEST was created to solve a persistent frustration: finding a genuinely well-designed home in India often meant wading through duplicate ads, inflated pricing, and opaque paperwork.
            </p>
            <p className="mt-4 text-base leading-relaxed text-[#5A5F5B]">
              We bring together architectural curation, 14-point legal title & RERA verification, and direct relationships with owners and vetted advisory partners.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/buy"
                className="inline-flex items-center gap-2 rounded-full bg-[#315C49] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#264839]"
              >
                Explore Residences
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-white px-6 py-3 text-sm font-semibold text-[#202321] transition hover:border-[#315C49]"
              >
                Meet Our Advisory
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[#E5E0D5] bg-white p-2 shadow-sm">
              <SafeImage
                src={FIXTURE_ABOUT_IMAGE}
                alt="Curated modern residential living room"
                className="h-[380px] w-full rounded-2xl object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Metrics & Pillars */}
      <section className="border-y border-[#E5E0D5] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
            {[
              { value: '6 Cities', label: 'Primary Residential Markets' },
              { value: '14-Point', label: 'Title & RERA Document Audit' },
              { value: '100%', label: 'Transparent INR Pricing' },
              { value: 'Zero', label: 'Duplicate Broker Spam' },
            ].map((stat) => (
              <div key={stat.label} className="border-l-2 border-[#315C49] pl-5">
                <p className="text-3xl font-extrabold text-[#202321]">{stat.value}</p>
                <p className="mt-1 text-xs font-medium text-[#5A5F5B]">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3 Core Standards */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold tracking-tight text-[#202321]">
          The STAYNEST Standard
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: 'Legal & RERA Rigor',
              body: 'Before a listing earns the RERA & Title Verified badge, our compliance desk verifies registration numbers, Khata/Sanad extracts, and occupancy certificates.',
            },
            {
              icon: Award,
              title: 'Design-First Selection',
              body: 'We spotlight homes with enduring materiality—natural stone, cross-ventilation, generous setbacks, and authentic neighborhood character.',
            },
            {
              icon: Users,
              title: 'Dedicated Role Portals',
              body: 'Buyers, Homeowners, Certified Agents, and Compliance Admins collaborate inside purpose-built dashboards with transparent status tracking.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-[#E5E0D5] bg-white p-6"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8EFEA] text-[#315C49]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#202321]">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5A5F5B]">{card.body}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-3xl bg-[#EFECE5] p-8 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#315C49] text-white">
              <FileCheck2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#202321]">
                Partner with STAYNEST as a Seller or Certified Agent
              </h3>
              <p className="mt-1 text-sm text-[#5A5F5B]">
                Create an account to submit residential listings and manage private viewings.
              </p>
            </div>
          </div>
          <Link
            to="/register"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#315C49] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#264839]"
          >
            <Building2 className="h-4 w-4" />
            Get Started
          </Link>
        </div>
      </section>
    </div>
  );
};
