import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E8EFEA] text-[#315C49]">
      <Compass className="h-8 w-8" />
    </div>
    <h1 className="mt-6 text-3xl font-bold text-[#202321]">Page Not Found</h1>
    <p className="mt-2 text-sm text-[#5A5F5B]">
      The residence or route you requested could not be located. Explore our active listings or return home.
    </p>
    <div className="mt-6 flex gap-3">
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-full bg-[#315C49] px-5 py-2.5 text-sm font-semibold text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Homepage
      </Link>
      <Link
        to="/search"
        className="rounded-full border border-[#E5E0D5] bg-white px-5 py-2.5 text-sm font-semibold text-[#202321]"
      >
        Search Residences
      </Link>
    </div>
  </div>
);
