# Database changes for Maintenance & Engineering

Use the setup script **or** enter these by hand in Directus. Names must match exactly (lowercase).

Every new table needs `id`: Integer, primary key, auto-increment. Fields are nullable unless noted.

## rooms_hos (existing table: add these fields)

| Field | Type | Note |
|---|---|---|
| `is_ooo` | Boolean | Default false |
| `ooo_reason` | Text |  |
| `ooo_until` | DateTime |  |

## maintenance_work_orders_hos (new table)

| Field | Type | Note |
|---|---|---|
| `ticket_code` | String | Unique |
| `room_id` | Integer |  |
| `location_label` | String |  |
| `area_type` | String |  |
| `asset_id` | Integer |  |
| `source_type` | String |  |
| `source_task_id` | String |  |
| `category` | String |  |
| `priority` | String |  |
| `status` | String |  |
| `description` | Text |  |
| `blocks_availability` | Boolean | Default false |
| `assigned_to` | Integer |  |
| `reported_by` | Integer |  |
| `estimated_cost` | Decimal (12,2) |  |
| `contractor_cost` | Decimal (12,2) |  |
| `actual_cost` | Decimal (12,2) |  |
| `labor_minutes` | Integer |  |
| `resolution_notes` | Text |  |
| `eta` | DateTime |  |
| `due_date` | Date |  |
| `created_at` | DateTime |  |
| `responded_at` | DateTime |  |
| `started_at` | DateTime |  |
| `resolved_at` | DateTime |  |
| `verified_at` | DateTime |  |
| `created_by` | Integer |  |
| `updated_by` | Integer |  |

## maintenance_assets_hos (new table)

| Field | Type | Note |
|---|---|---|
| `asset_tag` | String | Unique |
| `name` | String |  |
| `category` | String |  |
| `room_id` | Integer |  |
| `location` | String |  |
| `serial_number` | String |  |
| `vendor_name` | String |  |
| `warranty_until` | Date |  |
| `pm_interval_days` | Integer |  |
| `last_pm_at` | Date |  |
| `next_pm_at` | Date |  |
| `status` | String |  |
| `created_at` | DateTime |  |
| `created_by` | Integer |  |
| `updated_by` | Integer |  |

## maintenance_parts_log_hos (new table)

| Field | Type | Note |
|---|---|---|
| `work_order_id` | Integer |  |
| `part_name` | String |  |
| `qty` | Decimal (12,2) |  |
| `unit_cost` | Decimal (12,2) |  |
| `total_cost` | Decimal (12,2) |  |
| `logged_by` | Integer |  |
| `created_at` | DateTime |  |

## maintenance_audit_hos (new table)

| Field | Type | Note |
|---|---|---|
| `work_order_id` | Integer |  |
| `room_id` | Integer |  |
| `action` | String |  |
| `detail` | Text |  |
| `user_id` | Integer |  |
| `created_at` | DateTime |  |

## maintenance_photos_hos (new table)

| Field | Type | Note |
|---|---|---|
| `work_order_id` | Integer |  |
| `data_url` | Text |  |
| `uploaded_by` | Integer |  |
| `created_at` | DateTime |  |

## maintenance_policies_hos (new table)

| Field | Type | Note |
|---|---|---|
| `kind` | String |  |
| `code` | String |  |
| `value` | Decimal (12,2) |  |
| `updated_by` | Integer |  |

## operational_statuses (existing table: add only if id 5 is missing)

| id | status_name | ui_color_code |
|---|---|---|
| 5 | Out of Order | #e11d48 |

## Permissions

Give the app's token (`DIRECTUS_STATIC_TOKEN`) Read, Create and Update on every `maintenance_*` table, including any new `rooms_hos` fields.
