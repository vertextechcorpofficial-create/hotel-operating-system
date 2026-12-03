"use client";

import { useMemo, useCallback } from "react";
import { buildGridCells } from "../utils/utils";
import { CalendarCell } from "./CalendarCell";
import { DayStatusCache, FlatInventoryLookup } from "../types/types";

interface Props {
  year: number;
  month: number;
  inventoryLookup: FlatInventoryLookup;
  dynamicCapacity: number;
  checkInDate: string | null;
  checkOutDate: string | null;
  hoverDate: string | null;
  onCellClick: (dateStr: string, isSoldOut: boolean) => void;
  onCellHover: (dateStr: string | null) => void;
}

export const MonthPane = ({
  year,
  month,
  inventoryLookup,
  dynamicCapacity,
  checkInDate,
  checkOutDate,
  hoverDate,
  onCellClick,
  onCellHover,
}: Props) => {
  const cells = useMemo(() => buildGridCells(year, month), [year, month]);
  const todayTimestamp = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }, []);

  // Determines the availability status of a given calendar date grid square cleanly using flat day records
  const getStatus = useCallback(
    (dateStr: string): DayStatusCache => {
      // Normalize layout strings to match DB format (e.g., converts "2026-6-1" to "2026-06-01")
      const parts = dateStr.split("-");
      const normalizedKey =
        parts.length === 3
          ? `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`
          : dateStr;

      // Look up using both variants to guarantee a match
      const dayRecord =
        inventoryLookup[normalizedKey] || inventoryLookup[dateStr];

      if (!dayRecord) {
        const available = Math.max(0, dynamicCapacity);
        return {
          isFullySoldOut: available <= 0,
          lowInventoryAlert: available > 0 && available <= 3,
          availableRoomsCount: available,
        };
      }

      const available = dayRecord.remainingAvailable;

      return {
        isFullySoldOut: available <= 0,
        lowInventoryAlert: available > 0 && available <= 3,
        availableRoomsCount: available,
      };
    },
    [inventoryLookup, dynamicCapacity],
  );

  const rangeEnd = checkOutDate ?? (checkInDate ? hoverDate : null);

  const parseAbsDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  };

  const getIsPast = (dateStr: string) => parseAbsDate(dateStr) < todayTimestamp;
  const getIsToday = (dateStr: string) => parseAbsDate(dateStr) === todayTimestamp;

  const getIsEndpoint = (dateStr: string) => {
    return (
      dateStr === checkInDate ||
      dateStr === checkOutDate ||
      (!!checkInDate &&
        !checkOutDate &&
        dateStr === hoverDate &&
        dateStr !== checkInDate)
    );
  };

  const getIsInRange = (dateStr: string) => {
    if (!checkInDate || !rangeEnd) return false;
    const current = parseAbsDate(dateStr);
    const start = parseAbsDate(checkInDate);
    const end = parseAbsDate(rangeEnd);
    if (start >= end) return false;
    return current > start && current < end;
  };

  return (
    <div className="flex-1 min-w-0 font-sans">
      <h3 className="text-xs font-bold uppercase tracking-[0.15em] mb-5 text-center text-zinc-800">
        {new Date(year, month).toLocaleString("en-US", {
          month: "long",
          year: "numeric",
        })}
      </h3>

      {/* Weekday Row Labels */}
      <div className="grid grid-cols-7 mb-1 border-b border-zinc-100 pb-1">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <span
            key={d}
            className="text-center text-[9px] font-bold text-zinc-400 uppercase tracking-widest py-1"
          >
            {d}
          </span>
        ))}
      </div>

      {/* Day Cells Grid Track */}
      <div className="grid grid-cols-7 gap-px bg-zinc-100 border border-zinc-100">
        {cells.map((cell, i) => {
          if (!cell.dateStr || !cell.dayNumber) {
            return <div key={`empty-${i}`} className="min-h-[56px] bg-white" />;
          }

          const status = getStatus(cell.dateStr);

          return (
            <CalendarCell
              key={cell.dateStr}
              dateStr={cell.dateStr}
              dayNumber={cell.dayNumber}
              isPast={getIsPast(cell.dateStr)}
              isToday={getIsToday(cell.dateStr)}
              isFullySoldOut={status.isFullySoldOut}
              lowInventoryAlert={status.lowInventoryAlert}
              availableRoomsCount={status.availableRoomsCount}
              isEndpoint={getIsEndpoint(cell.dateStr)}
              inRange={getIsInRange(cell.dateStr)}
              onClick={onCellClick}
              onHover={onCellHover}
            />
          );
        })}
      </div>
    </div>
  );
};
