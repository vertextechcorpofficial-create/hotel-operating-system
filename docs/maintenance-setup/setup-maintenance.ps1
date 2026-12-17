# Adds the Maintenance & Engineering tables and fields to Directus.
# Add-only: it skips anything that already exists. It never changes or deletes data.
# Run: powershell -ExecutionPolicy Bypass -File docs\maintenance-setup\setup-maintenance.ps1 -Url <your Directus URL>
param([Parameter(Mandatory = $true)][string]$Url)
$ErrorActionPreference = "Stop"
$secure = Read-Host "Directus admin token" -AsSecureString
$token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
$h = @{ Authorization = "Bearer $token" }

function Exists($path) { try { Invoke-RestMethod "$Url/$path" -Headers $h | Out-Null; return $true } catch { return $false } }
function Post($path, $body) {
    Invoke-RestMethod "$Url/$path" -Method Post -Headers $h -ContentType "application/json" -Body ($body | ConvertTo-Json -Depth 8) | Out-Null
}
function Field($spec) {
    $name, $type = $spec.Split(":")
    $f = @{ field = $name; type = $type; meta = @{}; schema = @{} }
    if ($name -eq "ticket_code" -or $name -eq "asset_tag") { $f.schema = @{ is_unique = $true } }
    if ($name -eq "is_ooo" -or $name -eq "blocks_availability") { $f.schema = @{ default_value = $false } }
    # Directus defaults to decimal(10,5), which cannot hold 100,000 or more.
    if ($type -eq "decimal") { $f.schema = @{ numeric_precision = 12; numeric_scale = 2 } }
    return $f
}
function Table($name, $fields) {
    if (-not (Exists "collections/$name")) {
        $id = @{ field = "id"; type = "integer"; meta = @{ hidden = $true }; schema = @{ is_primary_key = $true; has_auto_increment = $true } }
        Post "collections" @{ collection = $name; meta = @{}; schema = @{}; fields = @($id) }
        Write-Host "Created table $name"
    }
    foreach ($spec in $fields) {
        $n = $spec.Split(":")[0]
        if (-not (Exists "fields/$name/$n")) { Post "fields/$name" (Field $spec); Write-Host "  added $name.$n" }
    }
}

if (-not (Exists "collections/rooms_hos")) { throw "Cannot read rooms_hos. Check the URL and token." }

Table "rooms_hos" @("is_ooo:boolean", "ooo_reason:text", "ooo_until:dateTime")
Table "maintenance_work_orders_hos" @("ticket_code:string", "room_id:integer", "location_label:string", "area_type:string", "asset_id:integer",
    "source_type:string", "source_task_id:string", "category:string", "priority:string", "status:string", "description:text",
    "blocks_availability:boolean", "assigned_to:integer", "reported_by:integer", "estimated_cost:decimal", "contractor_cost:decimal",
    "actual_cost:decimal", "labor_minutes:integer", "resolution_notes:text", "eta:dateTime", "due_date:date", "created_at:dateTime",
    "responded_at:dateTime", "started_at:dateTime", "resolved_at:dateTime", "verified_at:dateTime", "created_by:integer", "updated_by:integer")
Table "maintenance_assets_hos" @("asset_tag:string", "name:string", "category:string", "room_id:integer", "location:string", "serial_number:string",
    "vendor_name:string", "warranty_until:date", "pm_interval_days:integer", "last_pm_at:date", "next_pm_at:date", "status:string",
    "created_at:dateTime", "created_by:integer", "updated_by:integer")
Table "maintenance_parts_log_hos" @("work_order_id:integer", "part_name:string", "qty:decimal", "unit_cost:decimal", "total_cost:decimal", "logged_by:integer", "created_at:dateTime")
Table "maintenance_audit_hos" @("work_order_id:integer", "room_id:integer", "action:string", "detail:text", "user_id:integer", "created_at:dateTime")
Table "maintenance_photos_hos" @("work_order_id:integer", "data_url:text", "uploaded_by:integer", "created_at:dateTime")
Table "maintenance_policies_hos" @("kind:string", "code:string", "value:decimal", "updated_by:integer")

# Out of Order is room status 5 in the current app. Add the row only if it is missing.
if (-not (Exists "items/operational_statuses/5")) {
    Post "items/operational_statuses" @{ id = 5; status_name = "Out of Order"; ui_color_code = "#e11d48" }
    Write-Host "Added operational status 5 (Out of Order)"
}
Write-Host "Done. Now give the app's API token Read, Create and Update on the maintenance_* tables."
