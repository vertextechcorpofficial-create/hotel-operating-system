import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildProcurementSnapshot,
  getProcurementAuthActor,
  getProcurementStore,
  syncProcurementRecordToDirectus,
} from "@/modules/hotel-operating-system/procurement/lib/procurement-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createVendorSchema = z.object({
  name: z.string().trim().min(3, "Supplier legal name is required.").max(160),
  tinTaxId: z.string().trim().min(5, "TIN / Tax ID is required.").max(40),
  email: z.string().trim().email("Valid contact email is required."),
  category: z.enum(["linens", "fb", "amenities", "engineering"]),
  paymentTerms: z.enum(["Net 30", "Net 15", "COD"]),
});

const toggleVendorSchema = z.object({
  vendorId: z.coerce.number().int().positive(),
});

export async function GET() {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = await buildProcurementSnapshot();
  return NextResponse.json({ success: true, data: snapshot });
}

export async function POST(request: NextRequest) {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createVendorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vendor payload." },
        { status: 400 }
      );
    }

    const store = getProcurementStore();
    const code = `VND-${String(store.vendors.length + 1).padStart(3, "0")}`;
    const newVendor = {
      id: Date.now(),
      code,
      name: parsed.data.name,
      tinTaxId: parsed.data.tinTaxId,
      contactPerson: "Account Manager",
      email: parsed.data.email,
      phone: "+63 2 8000-0000",
      category: parsed.data.category,
      paymentTerms: parsed.data.paymentTerms,
      onTimeRate: 100,
      totalSpend: 0,
      status: "active" as const,
    };

    store.vendors.push(newVendor);
    void syncProcurementRecordToDirectus({
      recordType: "vendor",
      code: newVendor.code,
      status: newVendor.status,
      payload: newVendor as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json(
      { success: true, data: snapshot, vendor: newVendor },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to register vendor." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = toggleVendorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid vendor ID." }, { status: 400 });
    }

    const store = getProcurementStore();
    const vendor = store.vendors.find((v) => v.id === parsed.data.vendorId);
    if (!vendor) {
      return NextResponse.json({ error: "Vendor not found." }, { status: 404 });
    }

    vendor.status = vendor.status === "blacklisted" ? "active" : "blacklisted";
    void syncProcurementRecordToDirectus({
      recordType: "vendor",
      code: vendor.code,
      status: vendor.status,
      payload: vendor as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json({ success: true, data: snapshot, vendor });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update vendor." },
      { status: 500 }
    );
  }
}
