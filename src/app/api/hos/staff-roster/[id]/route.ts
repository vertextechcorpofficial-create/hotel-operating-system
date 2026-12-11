import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRestViolation } from "@/modules/hotel-operating-system/staff-roster/lib/roster-engine";
import {
  appendRosterAudit,
  getAuthActor,
  getRosterStoreRef,
  getRosterWorkspace,
  syncAttendanceToDirectus,
  syncRequestToDirectus,
  syncScheduleCellToDirectus,
} from "@/modules/hotel-operating-system/staff-roster/lib/roster-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z.enum(["Manager", "Staff", "HR"]).default("Manager");

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("resolve_exception"),
    role: roleSchema,
    clockIn: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Clock-in must be valid 24h HH:MM."),
    clockOut: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Clock-out must be valid 24h HH:MM.")
      .optional(),
    reason: z
      .string()
      .trim()
      .min(3, "Reason must be at least 3 characters.")
      .max(400)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Reason must include meaningful words (not only numbers or symbols)."
      ),
  }),
  z.object({
    action: z.literal("peer_accept_swap"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("decide_request"),
    role: roleSchema,
    decision: z.enum(["Approved", "Rejected"]),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const store = getRosterStoreRef();

  if (data.action === "resolve_exception") {
    if (data.role !== "Manager" && data.role !== "HR") {
      return NextResponse.json(
        { error: "Only Managers or HR/Admin can edit attendance punches." },
        { status: 403 }
      );
    }
    const log = store.attendanceLogs.find((a) => a.id === id);
    if (!log) {
      return NextResponse.json(
        { error: "Attendance record not found." },
        { status: 404 }
      );
    }
    if (log.status !== "Flagged Exception") {
      return NextResponse.json(
        {
          error: `Attendance log ${log.id} is "${log.status}", not a Flagged Exception.`,
        },
        { status: 409 }
      );
    }
    const emp = store.staffList.find((s) => s.id === log.empId);
    log.clockIn = data.clockIn || log.clockIn;
    if (data.clockOut) {
      const hourNum = Number(data.clockOut.split(":")[0]);
      log.clockOut =
        log.overnightAttr && hourNum < 12 ? `${data.clockOut} (+1d)` : data.clockOut;
      log.status = "Clocked Out";
    } else {
      log.status = "Clocked In";
    }
    log.flag = "";
    await syncAttendanceToDirectus(log, false, data.reason);
    await appendRosterAudit(
      data.role,
      "Punch Edit / Exception Approved",
      `${emp?.name || log.empId} (${log.id}) adjusted to ${log.clockIn}–${log.clockOut || "OPEN"}. Reason: "${data.reason}"`
    );
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `Attendance log ${log.id} resolved and recorded in audit trail.`,
    });
  }

  if (data.action === "peer_accept_swap") {
    const reqItem = store.leaveSwapRequests.find((r) => r.id === id);
    if (!reqItem) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }
    if (reqItem.type !== "Shift Swap" || reqItem.status !== "Submitted") {
      return NextResponse.json(
        { error: "Only submitted shift swaps can be peer-accepted." },
        { status: 400 }
      );
    }
    reqItem.status = "Peer Accepted";
    await syncRequestToDirectus(reqItem, false);
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `Peer accepted swap ${reqItem.id}. Now ready for Department Manager approval.`,
    });
  }

  // decide_request
  if (data.role !== "Manager") {
    return NextResponse.json(
      { error: "Only Department Managers can approve or reject requests." },
      { status: 403 }
    );
  }
  const reqItem = store.leaveSwapRequests.find((r) => r.id === id);
  if (!reqItem) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }
  if (reqItem.status === "Approved" || reqItem.status === "Rejected") {
    return NextResponse.json(
      {
        error: `Request ${reqItem.id} is already "${reqItem.status}" and cannot be decided again.`,
      },
      { status: 409 }
    );
  }

  if (data.decision === "Approved" && reqItem.type === "Shift Swap") {
    if (reqItem.status !== "Peer Accepted") {
      return NextResponse.json(
        { error: "Shift swaps require peer acceptance before manager approval." },
        { status: 400 }
      );
    }
    if (reqItem.peerId) {
      const shiftA = store.staffSchedules[reqItem.empId]?.[reqItem.dateKey] || "";
      const shiftB = store.staffSchedules[reqItem.peerId]?.[reqItem.dateKey] || "";
      const violA = shiftB
        ? checkRestViolation(
            reqItem.empId,
            reqItem.dateKey,
            shiftB as never,
            store.days,
            store.staffSchedules
          )
        : null;
      const violB = shiftA
        ? checkRestViolation(
            reqItem.peerId,
            reqItem.dateKey,
            shiftA as never,
            store.days,
            store.staffSchedules
          )
        : null;
      if (violA || violB) {
        return NextResponse.json(
          {
            error: `Cannot approve swap: 11h rest rule violation (${violA || violB}).`,
          },
          { status: 409 }
        );
      }
      if (!store.staffSchedules[reqItem.empId]) {
        store.staffSchedules[reqItem.empId] = {};
      }
      if (!store.staffSchedules[reqItem.peerId]) {
        store.staffSchedules[reqItem.peerId] = {};
      }
      store.staffSchedules[reqItem.empId][reqItem.dateKey] = shiftB;
      store.staffSchedules[reqItem.peerId][reqItem.dateKey] = shiftA;
      await syncScheduleCellToDirectus(
        reqItem.empId,
        reqItem.dateKey,
        shiftB,
        store.rosterStatus,
        undefined,
        auth.actor
      );
      await syncScheduleCellToDirectus(
        reqItem.peerId,
        reqItem.dateKey,
        shiftA,
        store.rosterStatus,
        undefined,
        auth.actor
      );
      await appendRosterAudit(
        data.role,
        "Approved Shift Swap",
        `Swapped shifts on ${reqItem.dateKey} between ${reqItem.empId} and ${reqItem.peerId}.`
      );
    }
    reqItem.status = "Approved";
    await syncRequestToDirectus(reqItem, false, auth.actor);
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `Swap ${reqItem.id} approved! Weekly Roster updated and both staff notified.`,
    });
  }

  if (data.decision === "Approved" && reqItem.type === "Leave") {
    if (!store.staffSchedules[reqItem.empId]) {
      store.staffSchedules[reqItem.empId] = {};
    }
    store.staffSchedules[reqItem.empId][reqItem.dateKey] = "";
    await syncScheduleCellToDirectus(
      reqItem.empId,
      reqItem.dateKey,
      "",
      store.rosterStatus,
      undefined,
      auth.actor
    );
    await appendRosterAudit(
      data.role,
      "Approved Leave",
      `Cleared ${reqItem.empId} from ${reqItem.dateKey} roster.`
    );
    reqItem.status = "Approved";
    await syncRequestToDirectus(reqItem, false, auth.actor);
    const workspace = await getRosterWorkspace();
    return NextResponse.json({
      workspace,
      message: `Leave ${reqItem.id} approved and roster slot cleared.`,
    });
  }

  reqItem.status = "Rejected";
  await syncRequestToDirectus(reqItem, false, auth.actor);
  const workspace = await getRosterWorkspace();
  return NextResponse.json({
    workspace,
    message: `Request ${reqItem.id} marked Rejected.`,
  });
}
