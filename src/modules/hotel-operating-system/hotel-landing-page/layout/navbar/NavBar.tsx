"use client";

import { useState, useEffect, type FormEvent } from "react";
import { Search, Globe, Menu, X, LogOut, User } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";

export function NavBar() {
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [guest, setGuest] = useState<{
    id: number;
    email: string;
    name: string;
  } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const pathname = usePathname(); // Reads the active route location to handle focus styles
  const router = useRouter();

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setIsOpen(false);
    router.push(
      trimmed
        ? `/hotel-landing-page/rooms?search=${encodeURIComponent(trimmed)}`
        : "/hotel-landing-page/rooms"
    );
  };

  // Replaced arbitrary Link placeholder strings with exact funnel path strings
  const navLinks = [
    { label: "Home", path: "/hotel-landing-page/home" },
    { label: "Rooms", path: "/hotel-landing-page/rooms" }, // Points straight to your full grid catalog
    { label: "Amenities", path: "/hotel-landing-page/amenities" },
    { label: "Offers", path: "/hotel-landing-page/offers" },
    { label: "Contact", path: "/hotel-landing-page/contact" }
  ];

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 50;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/hotel-landing-page/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { authenticated?: boolean; guest?: { id: number; email: string; name: string } | null } | null) => {
        if (!active) return;
        setGuest(json?.authenticated && json.guest ? json.guest : null);
      })
      .catch(() => {
        if (active) setGuest(null);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/hotel-landing-page/auth/logout", { method: "POST" });
      setGuest(null);
      setIsOpen(false);
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      {/* Outer structural context wrapper */}
      <nav
        className={`fixed left-0 right-0 z-50 flex justify-center items-center transition-all duration-300 top-0 px-0 ${
          isScrolled ? "lg:top-3 lg:px-6" : ""
        }`}
      >
        <div
          className={`w-full flex items-center justify-between h-[60px] px-4 sm:px-6 transition-all duration-300 ${
            isOpen 
              ? "bg-transparent lg:bg-white" 
              : "bg-white"
          } ${
            isScrolled
              ? "lg:max-w-[1200px] lg:bg-white/95 lg:backdrop-blur-md lg:rounded-full lg:shadow-none lg:border lg:border-neutral-200/80"
              : "max-w-full border-b border-transparent"
          }`}
        >
          {/* Left Side: Logo + Desktop Links */}
          <div className="flex items-center gap-7">
            {/* Logo Wrapper */}
            <Link href="/hotel-landing-page/home" className="flex items-center gap-2.5 cursor-pointer select-none shrink-0">
              <span className="relative w-9 h-9 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#1E1C19] shrink-0">
                <Image
                  src="/images/hotel/manila-bayfront-emblem.png"
                  alt="Manila Bayfront crest"
                  width={36}
                  height={36}
                  unoptimized
                  className="w-full h-full object-cover"
                />
              </span>
              <span 
                className={`font-serif text-lg font-semibold tracking-tight transition-colors duration-300 ${
                  isOpen ? "text-white lg:text-[#1C1A17]" : "text-[#1C1A17]"
                }`}
              >
                Manila Bayfront
              </span>
            </Link>

            {/* Desktop Nav Links */}
            <div className="hidden lg:flex items-center gap-6">
              {navLinks.map((link) => {
                // Determine if link matches the current URL path string location exactly
                const isActive = pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    href={link.path}
                    className={`relative text-[13px] uppercase tracking-[0.14em] py-1 leading-none transition-colors duration-300 ${
                      isActive
                        ? "text-[#1C1A17] font-semibold after:absolute after:-bottom-2 after:left-0 after:right-0 after:h-[1.5px] after:bg-[#C59B27] after:content-['']"
                        : "text-[#1C1A17]/65 font-medium hover:text-[#1C1A17]"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right Side: Search, Actions & Mobile Menu Button */}
          <div className="flex items-center gap-3.5">
            {/* Search Bar */}
            <form onSubmit={handleSearch} className="hidden xl:flex w-[220px] h-[38px]">
              <div className="relative w-full h-full">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search suites..."
                  aria-label="Search rooms"
                  className="w-full h-full rounded-full border bg-[#FAF8F5] border-[#D4AF37]/25 text-[#1C1A17] placeholder:text-[#1C1A17]/40 focus:bg-white focus:border-[#C59B27] pl-10 pr-4 text-xs outline-none transition-all duration-300"
                />
                <Search
                  size={14}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#C59B27]"
                />
              </div>
            </form>

            <div className="hidden sm:flex items-center gap-3">
              {guest ? (
                <div className="inline-flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1A17] px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#D4AF37]/30 max-w-[160px] truncate">
                    <User size={13} className="text-[#C59B27] shrink-0" />
                    <span className="truncate">{guest.name}</span>
                  </span>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    aria-label="Sign Out"
                    className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.12em] font-semibold text-[#1C1A17]/75 hover:text-[#1C1A17] transition-colors whitespace-nowrap px-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <LogOut size={13} />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/hotel-landing-page/login"
                  className="text-xs uppercase tracking-[0.14em] font-semibold text-[#1C1A17]/75 hover:text-[#1C1A17] transition-colors whitespace-nowrap px-2"
                >
                  Sign In
                </Link>
              )}
              <Link
                href="/hotel-landing-page/availability"
                className="rounded-xl px-4 py-2 text-xs uppercase tracking-[0.14em] font-semibold whitespace-nowrap bg-[#1C1A17] text-white border border-[#C59B27]/40 hover:bg-[#C59B27] hover:text-white transition-colors"
              >
                Book Now
              </Link>
            </div>

            {/* Mobile Menu Toggle Button */}
            <button
              onClick={() => setIsOpen(!isOpen)}
              aria-label="Toggle menu"
              className={`lg:hidden p-2 rounded-full transition-all duration-300 cursor-pointer ${
                isOpen 
                  ? "text-white bg-white/15 hover:bg-white/25" 
                  : "text-[#111111] bg-neutral-100 hover:bg-neutral-200"
              }`}
            >
              {isOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </nav>

      {/* Slide-out Mobile Overlay Menu */}
      <div
        className={`fixed inset-0 z-40 bg-[#111111]/95 backdrop-blur-lg transform transition-transform duration-300 ease-in-out lg:hidden ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex flex-col h-full pt-[60px] px-6 pb-8 justify-between">
          <div className="flex flex-col gap-8 mt-6">
            <form onSubmit={handleSearch} className="relative w-full h-[48px] md:hidden">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rooms..."
                aria-label="Search rooms"
                className="w-full h-full rounded-full bg-white/10 border border-white/15 pl-12 pr-6 text-sm text-white placeholder:text-white/55 outline-none"
              />
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none text-white/65" />
            </form>

            {/* Mobile Link Mapping */}
            <div className="flex flex-col gap-5">
              {navLinks.map((link) => {
                const isActive = pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    href={link.path}
                    onClick={() => setIsOpen(false)} // Safely drop down drawer layer upon routing click
                    className={`text-left text-xl font-medium py-1 transition-colors ${
                      isActive
                        ? "text-white border-l-2 border-white pl-3"
                        : "text-white/70 pl-1"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Bottom Actions Footer */}
          <div className="flex flex-col gap-4 border-t border-white/10 pt-6">
            <div className="flex items-center justify-between px-1 text-white/70">
              <div className="flex items-center gap-2">
                <Globe size={18} />
                <span className="text-base">Language</span>
              </div>
              <span className="text-base font-semibold text-white">EN</span>
            </div>

            {guest ? (
              <div className="flex flex-col gap-2.5 mt-2">
                <div className="w-full border border-white/20 text-white rounded-[10px] py-2.5 px-3 text-sm font-medium flex items-center justify-center gap-2">
                  <User size={15} className="text-[#D4AF37]" />
                  <span className="truncate">{guest.name}</span>
                </div>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="w-full bg-white text-[#111111] rounded-[10px] py-3 text-sm font-semibold hover:bg-white/90 transition-colors text-center cursor-pointer disabled:opacity-50"
                >
                  {signingOut ? "Signing Out..." : "Sign Out"}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 mt-2">
                <Link
                  href="/hotel-landing-page/login"
                  onClick={() => setIsOpen(false)}
                  className="w-full border border-white/20 text-white rounded-[10px] py-3 text-sm font-medium hover:bg-white/5 transition-colors text-center"
                >
                  Log In
                </Link>
                <Link
                  href="/hotel-landing-page/signup"
                  onClick={() => setIsOpen(false)}
                  className="w-full bg-white text-[#111111] rounded-[10px] py-3 text-sm font-semibold hover:bg-white/90 transition-colors text-center"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}