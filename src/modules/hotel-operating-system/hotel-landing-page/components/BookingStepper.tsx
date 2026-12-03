"use client";

import { Check } from "lucide-react";

interface BookingStepperProps {
  currentStep: 1 | 2 | 3;
}

const STEPS = [
  { step: 1, label: "Select Room" },
  { step: 2, label: "Stay Dates" },
  { step: 3, label: "Guest & Payment" },
] as const;

export function BookingStepper({ currentStep }: BookingStepperProps) {
  return (
    <nav aria-label="Booking progress" className="mb-8">
      <ol className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs">
        {STEPS.map((item, idx) => {
          const isCompleted = item.step < currentStep;
          const isCurrent = item.step === currentStep;
          return (
            <li key={item.step} className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border transition-colors ${
                    isCurrent
                      ? "bg-zinc-950 text-white border-zinc-950"
                      : isCompleted
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-zinc-600 border-zinc-300"
                  }`}
                >
                  {isCompleted ? <Check size={12} strokeWidth={3} /> : item.step}
                </span>
                <span
                  className={`font-semibold tracking-wide ${
                    isCurrent
                      ? "text-zinc-950"
                      : isCompleted
                      ? "text-zinc-700"
                      : "text-zinc-500"
                  }`}
                >
                  {item.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <span className="hidden sm:inline-block w-8 h-px bg-zinc-300" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
