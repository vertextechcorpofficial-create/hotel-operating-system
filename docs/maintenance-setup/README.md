# Maintenance & Engineering setup

The module needs new Directus tables and `rooms_hos` OOO fields, listed in [DATABASE.md](DATABASE.md). Run the script or enter them by hand.

1. `powershell -ExecutionPolicy Bypass -File docs\maintenance-setup\setup-maintenance.ps1 -Url <Directus URL>` (asks for an admin token; add-only; not yet run on any server)
2. Give the app's token Read, Create and Update on the `maintenance_*` tables.
