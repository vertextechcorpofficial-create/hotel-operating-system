import { NextResponse } from 'next/server';
import { z } from 'zod';
import { directus, fail, isSupervisor, nowUtc, withStaff } from '../../_lib';

const patchSchema = z.object({
    status: z.enum(['in_progress', 'resolved']).optional(),
    priority: z.enum(['normal', 'high']).optional(), // unpin only
}).refine((b) => b.status || b.priority, 'Nothing to change.');

const NEXT: Record<string, string[]> = { open: ['in_progress', 'resolved'], in_progress: ['resolved'] };

/** PATCH /api/hos/staff-operations/handover/:id. Notes are never deleted and the author and message never change (spec 7). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    return withStaff(async (userId) => {
        const { id } = await params;
        if (!/^\d+$/.test(id)) return fail('Invalid note id.', 400);
        const parsed = patchSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid change.', 400);
        const { status, priority } = parsed.data;

        const note = await directus<{ status: string; priority: string }>(`shift_handover_notes_hos/${id}`);
        if (status && !NEXT[note.status]?.includes(status)) return fail(`Cannot change ${note.status} to ${status}.`, 409);
        if (priority) {
            if (note.priority !== 'pinned') return fail('This note is not pinned.', 409);
            if (!(await isSupervisor())) return fail('Only a supervisor can unpin a note.', 403);
        }
        const updated = await directus(`shift_handover_notes_hos/${id}`, {
            method: 'PATCH',
            body: { ...(status && { status }), ...(priority && { priority }), ...(status === 'resolved' && { resolved_by: userId, resolved_at: nowUtc() }) },
        });
        return NextResponse.json({ data: updated });
    });
}
