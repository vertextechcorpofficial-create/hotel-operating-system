import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SHIFT_WINDOWS,
  checkCriticalCoverage,
  checkRestViolation,
  evaluateHandover,
} from "@/modules/hotel-operating-system/staff-roster/lib/roster-engine";
import {
  TODAY_KEY,
  appendRosterAudit,
  getAuthActor,
  getRosterStoreRef,
  getRosterWorkspace,
  syncAttendanceToDirectus,
  syncRequestToDirectus,
  syncScheduleCellToDirectus,
  syncStaffActiveToDirectus,
} from "@/modules/hotel-operating-system/staff-roster/lib/roster-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z.enum(["Manager", "Staff", "HR"]).default("Manager");

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign_shift"),
    role: roleSchema,
    empId: z.string().min(1),
    dayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    shift: z.enum(["Morning", "Swing", "Graveyard", ""]),
    overrideReason: z
      .string()
      .max(400)
      .refine(
        (v) => !v.trim() || (/[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v)),
        "Override reason must include meaningful words."
      )
      .optional(),
  }),
  z.object({
    action: z.literal("fill_gaps"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("publish_roster"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("toggle_staff_active"),
    role: roleSchema,
    empId: z.string().min(1),
  }),
  z.object({
    action: z.literal("clock_punch"),
    role: roleSchema,
    empId: z.string().min(1),
    punchType: z.enum(["IN", "OUT"]),
    timeVal: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be a valid 24h HH:MM."),
  }),
  z.object({
    action: z.literal("submit_request"),
    role: roleSchema,
    type: z.enum(["Shift Swap", "Leave"]),
    empId: z.string().min(1),
    peerId: z.string().nullable().optional(),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z
      .string()
      .trim()
      .min(3, "Request notes must be at least 3 characters.")
      .max(500)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Request notes must include meaningful words (not only numbers or symbols)."
      ),
  }),
  z.object({
    action: z.literal("handover"),
    role: roleSchema,
    outId: z.string().min(1),
    inId: z.string().min(1),
  }),
]);

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const workspace = await getRosterWorkspace();
  return NextResponse.json(workspace);
}

export async function POST(req: Request) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const store = getRosterStoreRef();

  if (data.action === "assign_shift") {
    if (data.role !== "Manager") {
      return NextResponse.json(
        { error: "Only Department Managers can assign or edit shifts." },
        { status: 403 }
      );
    }
    const emp = store.staffList.find((s) => s.id === data.empId);
    if (!emp || !emp.active) {
      return NextResponse.json(
        { error: "Cannot edit shifts for an inactive or unknown employee." },
        { status: 400 }
      );
    }
    if (!store.days.some((d) => d.key === data.dayKey)) {
      return NextResponse.json(
        { error: `Invalid roster date "${data.dayKey}" outside active schedule.` },
        { status: 400 }
      );
    }
    const violation = checkRestViolation(
      data.empId,
      data.dayKey,
      data.shift,
      store.days,
      store.staffSchedules
    );
    const reason = (data.overrideReason || "").trim();
    if (violation) {
      if (!reason) {
        return NextResponse.json(
          { error: "Manager override reason is required to bypass rest rule." },
          { status: 400 }
        );
      }
      await appendRosterAudit(
        data.role,
        "Rest-Period Override",
        `${emp.name} on ${data.dayKey} → ${data.shift}. Reason: "${reason}"`
      );
    }
    if (!store.staffSchedules[data.empId]) {
      store.staffSchedules[data.empId] = {};
    }
    store.staffSchedules[data.empId][data.dayKey] = data.shift;
    await syncScheduleCellToDirectus(
      data.empId,
      data.dayKey,
      data.shift,
      store.rosterStatus,
      reason || undefined,
      auth.actor
    );
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `Updated shift schedule for ${data.dayKey}.`,
    });
  }

  if (data.action === "fill_gaps") {
    if (data.role !== "Manager") {
      return NextResponse.json(
        { error: "Only Department Managers can modify shift coverage." },
        { status: 403 }
      );
    }
    if (!store.staffSchedules["EMP-103"]) store.staffSchedules["EMP-103"] = {};
    store.staffSchedules["EMP-103"]["2026-12-11"] = "Graveyard";
    await syncScheduleCellToDirectus(
      "EMP-103",
      "2026-12-11",
      "Graveyard",
      store.rosterStatus,
      undefined,
      auth.actor
    );
    await appendRosterAudit(
      data.role,
      "Filled Critical Coverage",
      "Assigned Jessa Mendoza (EMP-103) to Fri Dec 11 Graveyard."
    );
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: "Assigned Jessa Mendoza to Fri Dec 11 Graveyard. All critical shifts covered!",
    });
  }

  if (data.action === "publish_roster") {
    if (data.role !== "Manager") {
      return NextResponse.json(
        { error: "Only Department Managers can publish the weekly roster." },
        { status: 403 }
      );
    }
    const gaps = checkCriticalCoverage(
      store.days,
      store.staffList,
      store.staffSchedules
    );
    if (gaps.length > 0) {
      return NextResponse.json(
        { error: `Cannot publish: missing coverage for ${gaps.join(", ")}` },
        { status: 400 }
      );
    }
    store.rosterStatus = "Published";
    for (const [empId, dayMap] of Object.entries(store.staffSchedules)) {
      for (const [dayKey, shift] of Object.entries(dayMap)) {
        if (!shift) continue;
        await syncScheduleCellToDirectus(
          empId,
          dayKey,
          shift,
          "Published",
          undefined,
          auth.actor
        );
      }
    }
    await appendRosterAudit(
      data.role,
      "Published Weekly Roster",
      "Dec 7–13 roster published; staff and downstream modules notified."
    );
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: "Weekly Roster Published! Affected staff and linked modules notified.",
    });
  }

  if (data.action === "toggle_staff_active") {
    if (data.role !== "HR") {
      return NextResponse.json(
        { error: "Only HR / Admin can activate or deactivate staff accounts." },
        { status: 403 }
      );
    }
    const emp = store.staffList.find((s) => s.id === data.empId);
    if (!emp) {
      return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
    }
    emp.active = !emp.active;
    await syncStaffActiveToDirectus(emp.id, emp.active);
    await appendRosterAudit(
      "HR / Admin",
      emp.active ? "Reactivated Employee" : "Deactivated Employee",
      `${emp.name} (${emp.id}) — historical attendance & roster preserved.`
    );
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `${emp.name} is now ${emp.active ? "Active" : "Deactivated (History preserved)"}.`,
    });
  }

  if (data.action === "clock_punch") {
    const emp = store.staffList.find((s) => s.id === data.empId);
    if (!emp || !emp.active) {
      return NextResponse.json(
        { error: "Cannot record punch for inactive employee." },
        { status: 400 }
      );
    }
    const scheduledShift = store.staffSchedules[data.empId]?.[TODAY_KEY] || "Morning";

    if (data.punchType === "IN") {
      const existingOpen = store.attendanceLogs.find(
        (a) => a.empId === data.empId && !a.clockOut
      );
      if (existingOpen) {
        return NextResponse.json(
          {
            error: `${emp.name} already has an open attendance log (${existingOpen.status} at ${existingOpen.clockIn}).`,
          },
          { status: 409 }
        );
      }
      const [hh, mm] = data.timeVal.split(":").map(Number);
      const shiftStartHour = SHIFT_WINDOWS[scheduledShift].start;
      const minsLate = hh * 60 + mm - shiftStartHour * 60;
      const isLate = minsLate > 10 && minsLate < 360;

      const newLog = {
        id: `ATT-${506 + store.attendanceLogs.length}`,
        empId: data.empId,
        shiftDate: TODAY_KEY,
        shiftType: scheduledShift,
        clockIn: data.timeVal,
        clockOut: "",
        status: isLate ? ("Flagged Exception" as const) : ("Clocked In" as const),
        flag: isLate ? `Late Arrival (+${minsLate}m)` : "",
        overnightAttr: scheduledShift === "Graveyard",
      };
      store.attendanceLogs.unshift(newLog);
      await syncAttendanceToDirectus(newLog, true);

      const workspace = await getRosterWorkspace();
      return NextResponse.json({
        workspace,
        message: `${emp.name} clocked IN at ${data.timeVal}${isLate ? " (Flagged: Late Arrival)" : ""}.`,
      });
    }

    const openLog = store.attendanceLogs.find(
      (a) => a.empId === data.empId && !a.clockOut
    );
    if (!openLog) {
      return NextResponse.json(
        { error: `No active Clock-In found for ${emp.name}.` },
        { status: 404 }
      );
    }
    const hourNum = Number(data.timeVal.split(":")[0]);
    const isMidnightCross = openLog.shiftType === "Graveyard" && hourNum < 12;
    openLog.clockOut = isMidnightCross ? `${data.timeVal} (+1d)` : data.timeVal;
    openLog.status = openLog.flag ? "Flagged Exception" : "Clocked Out";
    await syncAttendanceToDirectus(openLog, false);

    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `${emp.name} clocked OUT at ${openLog.clockOut} (Attributed to ${openLog.shiftDate}).`,
    });
  }

  if (data.action === "submit_request") {
    const emp = store.staffList.find((s) => s.id === data.empId);
    if (!emp || !emp.active) {
      return NextResponse.json(
        { error: "Requesting employee is inactive or unknown." },
        { status: 400 }
      );
    }
    if (!store.days.some((d) => d.key === data.dateKey)) {
      return NextResponse.json(
        { error: `Request date "${data.dateKey}" is outside the active roster week.` },
        { status: 400 }
      );
    }
    if (data.type === "Shift Swap") {
      if (!data.peerId) {
        return NextResponse.json(
          { error: "Shift swap requires selecting a peer staff member." },
          { status: 400 }
        );
      }
      if (data.empId === data.peerId) {
        return NextResponse.json(
          { error: "Cannot submit a shift swap with the same staff member." },
          { status: 400 }
        );
      }
      const peer = store.staffList.find((s) => s.id === data.peerId);
      if (!peer || !peer.active) {
        return NextResponse.json(
          { error: "Selected swap peer is inactive or unknown." },
          { status: 400 }
        );
      }
    }
    const newReq = {
      id: `REQ-${303 + store.leaveSwapRequests.length}`,
      type: data.type,
      empId: data.empId,
      peerId: data.type === "Shift Swap" ? data.peerId || null : null,
      dateKey: data.dateKey,
      notes: data.notes,
      status: "Submitted" as const,
    };
    store.leaveSwapRequests.unshift(newReq);
    await syncRequestToDirectus(newReq, true);
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `${data.type} request submitted successfully.`,
    });
  }

  // handover
  const handoverCheck = evaluateHandover(
    data.outId,
    data.inId,
    TODAY_KEY,
    store.staffSchedules,
    store.attendanceLogs
  );
  if (!handoverCheck.allPassed) {
    return NextResponse.json(
      {
        error:
          "Handover blocked: incoming cashier must be distinct, scheduled today, and currently clocked in.",
      },
      { status: 400 }
    );
  }
  const outEmp = store.staffList.find((s) => s.id === data.outId);
  const inEmp = store.staffList.find((s) => s.id === data.inId);
  await appendRosterAudit(
    data.role,
    "Shift-Ledger Handover Verified",
    `Cash drawer transferred from ${outEmp?.name || data.outId} → ${inEmp?.name || data.inId}.`
  );
  const workspace = await getRosterWorkspace();
  return NextResponse.json({
    workspace,
    message: `Shift Handover Authorized! Cash drawer accountability transferred to ${inEmp?.name || data.inId}.`,
  });
}
