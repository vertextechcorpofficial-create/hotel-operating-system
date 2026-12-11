import Link from "next/link";
import { Plus, X, CreditCard, Tag, CheckCircle2, AlertCircle } from "lucide-react";
import { RoomData } from "../../home/types/room.types";

interface BookingSummaryCardProps {
  matchedRooms: RoomData[];
  handleRemoveRoom: (id: number) => void;
  roomIdsRaw: string;
  checkinStr: string;
  checkoutStr: string;
  adultsCount: number;
  childrenCount: number;
  formatDisplayDate: (dateStr: string) => string;
  searchParamsStr: string;
  totalNights: number;
  baseSubtotal: number;
  promoDiscount?: number;
  appliedRules?: string[];
  promoInput?: string;
  promoFeedback?: { valid: boolean; message: string } | null;
  onPromoInputChange?: (val: string) => void;
  onApplyPromo?: () => void;
  totalInvoiceGross: number;
  isSubmitting: boolean;
  isSubmitDisabled?: boolean;
}

export function BookingSummaryCard({
  matchedRooms,
  handleRemoveRoom,
  roomIdsRaw,
  checkinStr,
  checkoutStr,
  adultsCount,
  childrenCount,
  formatDisplayDate,
  searchParamsStr,
  totalNights,
  baseSubtotal,
  promoDiscount = 0,
  appliedRules = [],
  promoInput = "",
  promoFeedback = null,
  onPromoInputChange,
  onApplyPromo,
  totalInvoiceGross,
  isSubmitting,
  isSubmitDisabled = false,
}: BookingSummaryCardProps) {
  return (
    <div className="lg:col-span-5 space-y-6">
      <div className="border border-zinc-200 bg-white rounded-sm p-6 space-y-6">
        <div className="border-b border-zinc-100 pb-4 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-900">Stay Summary Matrix</h3>
          <span className="border border-zinc-200 text-zinc-800 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm flex items-center gap-1">
            {matchedRooms.length} {matchedRooms.length === 1 ? "Space" : "Spaces"}
          </span>
        </div>
        
        <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1 divide-y divide-zinc-50">
          {matchedRooms.map((room, idx) => (
            <div key={room.id} className={`flex gap-4 items-center group/room ${idx > 0 ? 'pt-3' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={room.image} alt={room.name} className="w-16 aspect-[4/3] rounded-sm object-cover shrink-0 grayscale-[20%] border border-zinc-100" />
              <div className="min-w-0 flex-grow">
                <h4 className="font-serif text-sm text-zinc-900 truncate font-medium">{room.name}</h4>
                <span className="text-[10px] text-zinc-600 tracking-wide block mt-0.5">{room.bed}</span>
              </div>
              <div className="text-right shrink-0 flex items-center gap-2.5">
                <span className="text-xs font-bold text-zinc-900">₱{room.price.toLocaleString()}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveRoom(room.id)}
                  aria-label={`Remove ${room.name} from booking`}
                  className="p-1 text-zinc-500 hover:text-red-600 hover:bg-zinc-50 rounded-sm transition-colors cursor-pointer"
                  title="Remove from booking"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <Link 
          href={`/hotel-landing-page/rooms?roomIds=${roomIdsRaw}&checkin=${checkinStr}&checkout=${checkoutStr}&adults=${adultsCount}&children=${childrenCount}`}
          className="w-full py-2.5 border border-dashed border-zinc-300 hover:border-zinc-900 text-zinc-800 rounded-sm text-[10px] font-bold uppercase tracking-[0.15em] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus size={12} className="text-zinc-500" />
          Add Rooms to Booking
        </Link>

        <div className="relative group/date overflow-hidden rounded-sm border border-zinc-200 p-4 bg-zinc-50/50 flex items-center justify-between text-xs">
          <div className="grid grid-cols-3 gap-2 w-full">
            <div>
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600 block mb-1">Arrival</span>
              <p className="font-medium font-sans text-zinc-800 truncate">{formatDisplayDate(checkinStr)}</p>
            </div>
            <div className="border-l border-zinc-200 pl-3">
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600 block mb-1">Departure</span>
              <p className="font-medium font-sans text-zinc-800 truncate">{formatDisplayDate(checkoutStr)}</p>
            </div>
            <div className="border-l border-zinc-200 pl-3">
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-600 block mb-1">Occupancy</span>
              <p className="font-medium font-sans text-zinc-800 text-[11px] leading-tight">
                {adultsCount} {adultsCount === 1 ? "Adult" : "Adults"}
              </p>
              <p className="text-[10px] text-zinc-600 font-sans font-light mt-0.5">
                {childrenCount} {childrenCount === 1 ? "Child" : "Children"}
              </p>
            </div>
          </div>

          <Link 
            href={`/hotel-landing-page/availability?${searchParamsStr}`}
            className="sm:opacity-0 sm:group-hover/date:opacity-100 sm:absolute sm:inset-0 flex items-center justify-center sm:bg-zinc-950/0 sm:group-hover/date:bg-zinc-950/60 transition-all duration-300 sm:backdrop-blur-[0px] sm:group-hover/date:backdrop-blur-[2px] cursor-pointer text-center shrink-0"
          >
            <span className="bg-white border border-zinc-200 sm:border-0 text-zinc-900 text-[10px] font-bold uppercase tracking-[0.15em] px-3 py-1.5 sm:px-4 sm:py-2 rounded-sm shadow-xs sm:shadow-xl">
              Modify Dates
            </span>
          </Link>
        </div>

        <div className="pt-2 border-t border-zinc-100 space-y-3 text-xs font-sans">
          {onPromoInputChange && onApplyPromo ? (
            <div className="pb-2 border-b border-zinc-100 space-y-2">
              <label
                htmlFor="booking-promo-code"
                className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-700 flex items-center gap-1.5"
              >
                <Tag size={11} className="text-zinc-500" />
                Promo / Voucher Code
              </label>
              <div className="flex gap-2">
                <input
                  id="booking-promo-code"
                  type="text"
                  value={promoInput}
                  onChange={(e) => onPromoInputChange(e.target.value.toUpperCase())}
                  placeholder="e.g. BAYFRONT15"
                  className="flex-1 border border-zinc-200 rounded-sm px-3 py-2 text-xs font-mono uppercase text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
                <button
                  type="button"
                  onClick={onApplyPromo}
                  className="px-4 py-2 bg-zinc-900 hover:bg-black text-white text-[10px] font-bold uppercase tracking-[0.15em] rounded-sm cursor-pointer transition-colors"
                >
                  Apply
                </button>
              </div>
              {promoFeedback ? (
                <p
                  className={`text-[11px] flex items-center gap-1.5 font-medium ${
                    promoFeedback.valid ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {promoFeedback.valid ? (
                    <CheckCircle2 size={12} className="shrink-0" />
                  ) : (
                    <AlertCircle size={12} className="shrink-0" />
                  )}
                  <span>{promoFeedback.message}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-between items-center text-zinc-600">
            <span>Room Rate ({totalNights} {totalNights === 1 ? "Night" : "Nights"})</span>
            <span className="font-medium text-zinc-900">₱{baseSubtotal.toLocaleString()}</span>
          </div>
          {appliedRules.length > 0 ? (
            <div className="flex justify-between items-center text-zinc-600">
              <span>Seasonal / Rate Adjustment</span>
              <span className="font-medium text-zinc-800 truncate max-w-[180px]" title={appliedRules.join(", ")}>
                {appliedRules[0]}
              </span>
            </div>
          ) : null}
          {promoDiscount > 0 ? (
            <div className="flex justify-between items-center text-emerald-700">
              <span>Promo Discount</span>
              <span className="font-semibold">-₱{promoDiscount.toLocaleString()}</span>
            </div>
          ) : null}
          <div className="flex justify-between items-center text-zinc-600">
            <span>Inclusions</span>
            <span className="font-medium text-zinc-800">Wi-Fi, Pool &amp; Taxes</span>
          </div>
          <div className="flex justify-between items-center text-zinc-600">
            <span>Check-in / Check-out</span>
            <span className="font-medium text-zinc-800">2:00 PM / 12:00 PM</span>
          </div>
          <div className="pt-5 border-t border-zinc-200 flex justify-between items-baseline">
            <span className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-900">Total Invoice</span>
            <span className="text-2xl font-normal font-serif text-zinc-950">₱{totalInvoiceGross.toLocaleString()}</span>
          </div>
        </div>

        <button 
          type="submit" 
          disabled={isSubmitting || isSubmitDisabled} 
          className="w-full py-4 bg-zinc-950 hover:bg-black disabled:bg-zinc-100 disabled:text-zinc-400 disabled:cursor-not-allowed text-white font-bold text-[10px] uppercase tracking-[0.2em] rounded-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <CreditCard size={13} />
          {isSubmitting ? "Processing Transaction..." : "Authorize Agreement & Pay"}
        </button>
      </div>
    </div>
  );
}
