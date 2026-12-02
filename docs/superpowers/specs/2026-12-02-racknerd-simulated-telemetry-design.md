# RackNerd Simulated Telemetry Design

Date: 2026-12-02
Status: Approved by user on 2026-12-02

## Goal

Keep demonstration telemetry flowing to Supabase after the user's computer is off, and keep the existing operations website displaying the latest values. All generated readings must remain clearly simulated and isolated from real greenhouse devices.

## Existing Context

- RackNerd runs Ubuntu 24.04 with about 1 GiB RAM. The current website is served by `canopyos-web.service` through Python on `127.0.0.1:8080`; `cloudflared.service` and `sing-box` are also present. Node.js is not installed.
- The website already reads Supabase `sensor_readings` and refreshes its dashboard snapshot every 60 seconds. No frontend change or rebuild is needed for this data flow.
- The repository has a Wokwi receiver and a tested deterministic publisher in a separate development worktree. The publisher is not currently installed on RackNerd.
- The Wokwi Supabase migrations and cleanup task are present in source, but their remote state must be verified before starting any cloud-writing process.

## Selected Architecture

```text
RackNerd systemd: tomato-wokwi-simulator
  └─ Generate four synthetic metrics every 10 seconds
       └─ Publish to the fixed HiveMQ demo topic over MQTT/TCP 1883

RackNerd systemd: tomato-wokwi-ingest
  └─ Subscribe to the fixed demo topic
       └─ Validate the envelope and call the dedicated Supabase RPC over HTTPS 443
            └─ Store readings only for SIM-ESP32-01 as simulated

Existing operations website
  └─ Read Supabase and refresh every 60 seconds
```

MQTT is only the transport. The publisher generates values; the broker does not simulate sensors. The two services remain separate so their health and logs can be checked independently. The deployment must use only the publisher, receiver, and service configuration needed for this flow; unrelated frontend or working-tree changes are out of scope.

## Data and Safety Boundaries

- Each batch contains air temperature, air humidity, soil moisture, and light intensity for `SIM-ESP32-01` in the demo greenhouse. Every stored row must use `ingest_source = 'simulated'`; no physical STM32, ZigBee, gateway, or other device may be modified.
- The public HiveMQ broker is unauthenticated and shared. It is acceptable only for non-sensitive demo data. Do not send real sensor data, credentials, or personal data through it. The fixed demo topic and RPC validation are not a production trust boundary.
- Stop any local Wokwi publisher before enabling the RackNerd publisher, to avoid duplicate publishers claiming the same simulated device and topic.
- RackNerd may make outbound connections to HiveMQ TCP 1883 and Supabase HTTPS 443. The two new services open no listeners; preserve the existing website's loopback-only `127.0.0.1:8080` listener and add no public inbound port.
- Install Node.js 22 or a later compatible LTS runtime after checking the official installation source. Keep the new services in a dedicated directory, run them as a dedicated non-login system account, and do not reuse the website account or its files.
- The high-privilege Supabase server key belongs only in a server-side environment file owned by `root:tomato-iot`, mode `0640`. Never put it in Git, the browser bundle, MQTT firmware, command arguments, logs, screenshots, or chat.
- Preserve `canopyos-web.service`, `cloudflared.service`, sing-box, DNS, the existing tunnel, `443`, firewall/NAT/routing, and current website files. Do not add a public DNS record or listener.

## Cloud Database Gate

Before starting the receiver, use a read-only check to verify that the remote Supabase project contains the Wokwi device/channel migration (`20261127000000`), the restricted ingestion RPC migration (`20261127000001`), and the expected simulated-data cleanup job. If the remote migration history cannot be read or any prerequisite is missing, stop and report the exact missing item. Do not run `supabase db push`, `migration repair`, or SQL migrations without a separate explicit confirmation. Starting either service before the receiver prerequisites are verified is prohibited.

The existing cleanup policy should continue to delete only old simulated readings for the demo greenhouse. Do not change its retention period or delete data as part of this deployment.

## Rollout and Verification

1. Inspect the current dirty worktree and transfer only the required publisher/receiver source and dedicated systemd units into the RackNerd release; do not discard or stage unrelated local changes.
2. Run the service tests and TypeScript build locally. Verify the exact code and dependency set before deploying.
3. Read-only verify cloud migrations and RPC permissions. Stop if verification is unavailable or incomplete.
4. Install the Node runtime and isolated service files on RackNerd. Configure the server-only key through a protected local editor/session without printing it. Do not modify the existing website deployment.
5. Start the receiver first and verify `broker_subscribed`; then start the publisher and verify successful publish and accepted-message events without exposing payloads or secrets.
6. Query Supabase to confirm recent four-metric batches belong only to `SIM-ESP32-01` and are marked simulated. Confirm real-device rows and gateway status remain unchanged. Confirm the website updates within its existing polling/cache window (up to about 90 seconds).
7. Confirm the two new units are the only intended additions and existing web, tunnel, and sing-box services and public listeners are unchanged.

## Failure Handling and Rollback

If any prerequisite or verification fails, leave the receiver/publisher stopped and report the blocker. Rollback may disable and stop only the two new systemd units and remove only their dedicated deployment files. Never delete Supabase rows or migrations as part of rollback. Leave the website, tunnel, sing-box, DNS, firewall, and all unrelated user changes untouched.

## Non-Goals

- Connecting real sensors or changing existing MQTT bridge behavior.
- Changing the website UI, auth, domain, Cloudflare Tunnel, DNS, TLS, firewall, or sing-box configuration.
- Opening inbound ports or exposing the MQTT broker, Node service, or database.
- Applying or repairing remote Supabase migrations as an assumed part of deployment.
- Treating the public HiveMQ demo topic as private, authenticated, or production-grade.
