import type {
  AttendanceLog,
  ForecastDay,
  ScheduleMatrix,
  ShiftTemplate,
  StaffMember,
} from "../types";

export const MIN_REST_HOURS = 11;

export const SHIFT_WINDOWS: Record<
  ShiftTemplate,
  { start: number; end: number; label: string; badge: string }
> = {
  Morning: {
    start: 6,
    end: 14,
    label: "06:00–14:00",
    badge:
      "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  Swing: {
    start: 14,
    end: 22,
    label: "14:00–22:00",
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  Graveyard: {
    start: 22,
    end: 30,
    label: "22:00–06:00",
    badge:
      "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
};

export function checkRestViolation(
  empId: string,
  dayKey: string,
  newShift: ShiftTemplate | "",
  days: ForecastDay[],
  staffSchedules: ScheduleMatrix
): string | null {
  if (!newShift) return null;
  const dayIdx = days.findIndex((d) => d.key === dayKey);
  if (dayIdx === -1) return null;

  const newWin = SHIFT_WINDOWS[newShift];

  if (dayIdx > 0) {
    const prevKey = days[dayIdx - 1].key;
    const prevShift = staffSchedules[empId]?.[prevKey];
    if (prevShift) {
      const prevWin = SHIFT_WINDOWS[prevShift];
      const restHours = 24 + newWin.start - prevWin.end;
      if (restHours < MIN_REST_HOURS) {
        return `Rest-Period Violation: Previous day ${prevShift} (${prevWin.label}) to ${newShift} leaves only ${restHours}h rest (Minimum ${MIN_REST_HOURS}h required).`;
      }
    }
  }

  if (dayIdx < days.length - 1) {
    const nextKey = days[dayIdx + 1].key;
    const nextShift = staffSchedules[empId]?.[nextKey];
    if (nextShift) {
      const nextWin = SHIFT_WINDOWS[nextShift];
      const restHours = 24 + nextWin.start - newWin.end;
      if (restHours < MIN_REST_HOURS) {
        return `Rest-Period Violation: Assigning ${newShift} before next day's ${nextShift} (${nextWin.label}) leaves only ${restHours}h rest (Minimum ${MIN_REST_HOURS}h required).`;
      }
    }
  }

  return null;
}

export function checkCriticalCoverage(
  days: ForecastDay[],
  staffList: StaffMember[],
  staffSchedules: ScheduleMatrix
): string[] {
  const gaps: string[] = [];
  const criticalShifts: ShiftTemplate[] = ["Morning", "Swing", "Graveyard"];

  for (const d of days) {
    for (const shift of criticalShifts) {
      const covered = staffList.some(
        (s) =>
          s.active &&
          s.dept === "Front Desk" &&
          staffSchedules[s.id]?.[d.key] === shift
      );
      if (!covered) {
        gaps.push(`${d.label} ${d.dateShort} (Front Desk ${shift})`);
      }
    }
  }

  return gaps;
}

export interface HandoverEvaluation {
  isDifferentStaff: boolean;
  isScheduledToday: boolean;
  incomingShift: ShiftTemplate | "";
  isClockedIn: boolean;
  allPassed: boolean;
}

export function evaluateHandover(
  outId: string,
  inId: string,
  todayKey: string,
  staffSchedules: ScheduleMatrix,
  attendanceLogs: AttendanceLog[]
): HandoverEvaluation {
  const isDifferentStaff = Boolean(outId && inId && outId !== inId);
  const incomingShift = staffSchedules[inId]?.[todayKey] || "";
  const isScheduledToday = Boolean(incomingShift);
  const isClockedIn = attendanceLogs.some(
    (a) =>
      a.empId === inId &&
      a.shiftDate === todayKey &&
      a.status === "Clocked In"
  );

  return {
    isDifferentStaff,
    isScheduledToday,
    incomingShift,
    isClockedIn,
    allPassed: isDifferentStaff && isScheduledToday && isClockedIn,
  };
}

export function buildAttendanceCsv(
  attendanceLogs: AttendanceLog[],
  staffList: StaffMember[]
): string {
  const headers = [
    "LogID,EmployeeID,EmployeeName,Department,ShiftDate,ShiftTemplate,ClockIn,ClockOut,Status,Flags",
  ];
  const rows = attendanceLogs.map((a) => {
    const emp = staffList.find((s) => s.id === a.empId) || {
      name: a.empId,
      dept: "Unknown",
    };
    return [
      a.id,
      a.empId,
      `"${emp.name.replace(/"/g, '""')}"`,
      `"${emp.dept}"`,
      a.shiftDate,
      a.shiftType,
      a.clockIn,
      a.clockOut || "OPEN",
      a.status,
      `"${(a.flag || "").replace(/"/g, '""')}"`,
    ].join(",");
  });
  return headers.concat(rows).join("\n");
}
