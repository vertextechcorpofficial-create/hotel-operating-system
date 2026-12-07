import { UseFormRegister, FieldErrors } from "react-hook-form";
import { BookingFormValues } from "../schema/booking.schema";

interface BookingFormFieldsProps {
  register: UseFormRegister<BookingFormValues>;
  errors: FieldErrors<BookingFormValues>;
  requestAirportPickup?: boolean;
}

export function BookingFormFields({
  register,
  errors,
  requestAirportPickup = false,
}: BookingFormFieldsProps) {
  return (
    <div className="lg:col-span-7 space-y-10">
      <div className="border border-zinc-200 bg-white p-6 rounded-sm space-y-6">
        <div className="flex items-center gap-3 border-b border-zinc-100 pb-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600">01</span>
          <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-900">Guest Documentation Profile</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="guest-first-name" className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600">First Name</label>
            <input id="guest-first-name" type="text" {...register("firstName")} placeholder="Juan" className={`w-full h-10 px-3 text-sm text-zinc-900 bg-zinc-50/50 border rounded-sm outline-none font-sans transition-all placeholder:text-zinc-400 ${errors.firstName ? 'border-red-400 focus:border-red-500' : 'border-zinc-200 focus:border-zinc-900 focus:bg-white'}`} />
            {errors.firstName && <p className="text-red-600 text-[11px] tracking-normal font-sans mt-1">*{errors.firstName.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="guest-last-name" className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600">Last Name</label>
            <input id="guest-last-name" type="text" {...register("lastName")} placeholder="Dela Cruz" className={`w-full h-10 px-3 text-sm text-zinc-900 bg-zinc-50/50 border rounded-sm outline-none font-sans transition-all placeholder:text-zinc-400 ${errors.lastName ? 'border-red-400 focus:border-red-500' : 'border-zinc-200 focus:border-zinc-900 focus:bg-white'}`} />
            {errors.lastName && <p className="text-red-600 text-[11px] tracking-normal font-sans mt-1">*{errors.lastName.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="guest-email" className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600">Email Address</label>
            <input id="guest-email" type="email" {...register("email")} placeholder="juan@gmail.com" className={`w-full h-10 px-3 text-sm text-zinc-900 bg-zinc-50/50 border rounded-sm outline-none font-sans transition-all placeholder:text-zinc-400 ${errors.email ? 'border-red-400 focus:border-red-500' : 'border-zinc-200 focus:border-zinc-900 focus:bg-white'}`} />
            {errors.email && <p className="text-red-600 text-[11px] tracking-normal font-sans mt-1">*{errors.email.message}</p>}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="guest-phone" className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600">Contact Number</label>
            <input id="guest-phone" type="tel" maxLength={20} {...register("phone")} placeholder="09171234567 or +639171234567" className={`w-full h-10 px-3 text-sm text-zinc-900 bg-zinc-50/50 border rounded-sm outline-none font-sans transition-all placeholder:text-zinc-400 ${errors.phone ? 'border-red-400 focus:border-red-500' : 'border-zinc-200 focus:border-zinc-900 focus:bg-white'}`} />
            {errors.phone && <p className="text-red-600 text-[11px] tracking-normal font-sans mt-1">*{errors.phone.message}</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="guest-special-requests" className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600">Special Requests</label>
          <textarea id="guest-special-requests" {...register("specialRequests")} rows={3} placeholder="Interconnected room constraints, accessibility adjustments, or structural preferences..." className="w-full p-3 text-sm text-zinc-900 bg-zinc-50/50 border border-zinc-200 rounded-sm focus:border-zinc-900 focus:bg-white outline-none resize-none font-sans transition-all placeholder:text-zinc-400" />
        </div>

        <div className="pt-4 border-t border-zinc-100 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              {...register("requestAirportPickup")}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-950 focus:ring-zinc-900"
            />
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-zinc-900 block">
                Request NAIA Airport Pickup (Concierge Transfer)
              </span>
              <span className="text-[11px] text-zinc-600 font-sans">
                Our Transport Concierge team will queue a pickup request for your arrival date (₱2,500 standard sedan rate, settled at Front Desk).
              </span>
            </div>
          </label>

          {requestAirportPickup ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-zinc-50 border border-zinc-200 p-4 rounded-sm">
              <div className="space-y-1.5">
                <label
                  htmlFor="naia-terminal"
                  className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600"
                >
                  NAIA Terminal
                </label>
                <select
                  id="naia-terminal"
                  {...register("airportTerminal")}
                  defaultValue="NAIA Terminal 3"
                  className="w-full h-10 px-3 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-sm outline-none focus:border-zinc-900 font-sans"
                >
                  <option value="NAIA Terminal 1">NAIA Terminal 1</option>
                  <option value="NAIA Terminal 2">NAIA Terminal 2</option>
                  <option value="NAIA Terminal 3">NAIA Terminal 3</option>
                  <option value="NAIA Terminal 4">NAIA Terminal 4</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="naia-flight-number"
                  className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600"
                >
                  Flight Number
                </label>
                <input
                  id="naia-flight-number"
                  type="text"
                  {...register("flightNumber")}
                  placeholder="e.g. PR 102"
                  className="w-full h-10 px-3 text-sm text-zinc-900 bg-white border border-zinc-200 rounded-sm outline-none focus:border-zinc-900 font-sans placeholder:text-zinc-400"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="naia-pickup-time"
                  className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600"
                >
                  Est. Arrival Time
                </label>
                <input
                  id="naia-pickup-time"
                  type="time"
                  {...register("pickupTime")}
                  defaultValue="14:00"
                  className="w-full h-10 px-3 text-sm text-zinc-900 bg-white border border-zinc-200 rounded-sm outline-none focus:border-zinc-900 font-sans"
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="border border-zinc-200 bg-white p-6 rounded-sm space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600">02</span>
            <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-900">Mobile Wallet Gateway Verification</h2>
          </div>
          <span className="bg-zinc-950 text-white font-sans text-[9px] font-black tracking-[0.2em] px-2.5 py-1 rounded-sm select-none">GCASH</span>
        </div>
        
        <div className="space-y-1.5 max-w-sm">
          <label className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600">GCash Mobile Number</label>
          <input type="text" {...register("gcashNumber")} placeholder="09171234567" className={`w-full h-10 px-3 text-sm text-zinc-900 bg-zinc-50/50 border rounded-sm outline-none font-sans transition-all placeholder:text-zinc-400 ${errors.gcashNumber ? 'border-red-400 focus:border-red-500' : 'border-zinc-200 focus:border-zinc-900 focus:bg-white'}`} />
          {errors.gcashNumber && <p className="text-red-600 text-[11px] tracking-normal font-sans mt-1">*{errors.gcashNumber.message}</p>}
        </div>
      </div>
    </div>
  );
}
