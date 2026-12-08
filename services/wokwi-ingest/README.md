# Wokwi simulated telemetry receiver

This isolated Node.js service subscribes to the Wokwi ESP32 demo topic on the public HiveMQ broker and writes validated messages through the dedicated `ingest_wokwi_simulated_telemetry` Supabase RPC. It never publishes to MQTT, opens an HTTP port, or uses the production MQTT bridge.

The broker and topic are fixed in code:

```text
mqtt://broker.hivemq.com:1883
wokwi-demo/yc-tomato/SIM-TOMATO-01/devices/SIM-ESP32-01/telemetry
```

The public broker is shared and unauthenticated. This is a demo-only link: do not publish real greenhouse data, credentials, or personal information. Supabase maps sensor readings to the unplaced `SIM-ESP32-01` node in the demo `YC-TOMATO-01` greenhouse. Each accepted heartbeat marks the devices in that demo greenhouse `online` with `status_source = simulated` so the classroom overview is populated; this status is simulated and does not represent physical connectivity. Temperature and soil-moisture excursions are generated occasionally. Readings over the demo thresholds create clearly labeled `模拟告警` rows, which are resolved when the readings return to normal. No other greenhouse is modified.

## Always-on ECS demonstration

For classroom demos that should continue while the developer PC is off, use the separate deterministic publisher in `src/simulatorPublisher.ts` with the receiver. It publishes four bounded values every 10 seconds to the same fixed public demo topic. Normal values have modest fluctuations; a deterministic one-minute window in each five-minute cycle alternates between a high-temperature event and a low-soil-moisture event. The publisher refuses to start unless `WOKWI_SIMULATOR_PUBLISHER_ENABLED=true` is explicitly set. Stop the VS Code Wokwi simulator before starting the ECS publisher; both use the same demo device identity and must not run together.

On ECS, install `deploy/systemd/tomato-wokwi-ingest.service` and `deploy/systemd/tomato-wokwi-simulator.service` after building. The receiver alone reads the cloud service-role environment file. The simulator publisher has no Supabase credential. Follow [the Alibaba Cloud ECS runbook](../../docs/deployment/alibaba-cloud-ecs-wokwi-demo.md) for installation, restricted key permissions, checks, and stop commands. This remains classroom-only simulated data over a shared public broker.

## Optional simulated publisher

The receiver does not generate data by itself. The opt-in publisher below sends a deterministic, gently varying greenhouse profile to the same fixed topic. Its tomato-temperature curve is about 18°C overnight and 24–25°C in mid-afternoon, with higher relative humidity overnight; it is disabled by default, has no Supabase write credentials, and publishes only when the broker connection is online. It does not replay samples skipped while offline.

After building the service, create a dedicated config that contains no Supabase credentials. Set `WOKWI_SIMULATOR_PUBLISHER_ENABLED=true` only when you explicitly intend to run this demo publisher, then start it separately:

```bash
cp services/wokwi-ingest/.env.simulator.example services/wokwi-ingest/.env.simulator
chmod 600 services/wokwi-ingest/.env.simulator
# Set WOKWI_SIMULATOR_PUBLISHER_ENABLED=true in .env.simulator.
npm --prefix services/wokwi-ingest run start:simulator
```

Do not run the publisher during tests or as part of this implementation. The normal receiver can continue to consume Wokwi traffic independently.

## Cloud-first rollout

Do not start the cloud receiver until the linked Supabase project has been reviewed and the two Wokwi migrations have been applied. The migration history, pending migration set, and 10-day simulated-data cleanup boundary must be checked first. If remote migration history cannot be read, stop here and retry later; do not push migrations blindly.

1. From the repository root, install dependencies and build:

   ```bash
   npm --prefix services/wokwi-ingest install
   npm --prefix services/wokwi-ingest run build
   ```

2. Create a private cloud config from the checked-in template:

   ```bash
   cp services/wokwi-ingest/.env.example services/wokwi-ingest/.env.cloud
   chmod 600 services/wokwi-ingest/.env.cloud
   ```

3. Open `services/wokwi-ingest/.env.cloud` in a local editor and replace the placeholder with the Supabase project's `service_role` key. Get it from the project's API settings. Never put this key in the ESP32 sketch, website, terminal command arguments, Git, screenshots, or chat.

4. Start the cloud receiver in one terminal:

   ```bash
   npm --prefix services/wokwi-ingest run start:cloud
   ```

5. Start Wokwi in VS Code or the Wokwi web editor. The receiver should log `broker_subscribed` and then `message_accepted` with `readings: 4` as each batch arrives. Logs intentionally omit the payload and all credentials.

6. Verify in Supabase that the latest four readings belong to `SIM-ESP32-01` and have `ingest_source = 'simulated'`; verify its `status_source = 'simulated'`. Confirm `GW-01` and the STM32 nodes did not change. Stop the receiver with Ctrl+C.

## Local profile, only after cloud verification

Create a separate file; do not copy cloud credentials into it:

```bash
cp services/wokwi-ingest/.env.example services/wokwi-ingest/.env.local
chmod 600 services/wokwi-ingest/.env.local
```

In `.env.local`, set `WOKWI_INGEST_PROFILE=local`, `SUPABASE_URL=http://127.0.0.1:54321`, and the local Supabase `service_role` key from `npm exec -- supabase status -o env`. Keep the local key only in this ignored file. Start the local stack without resetting it, apply pending local migrations with `npm exec -- supabase migration up`, then run:

```bash
npm --prefix services/wokwi-ingest run start:local
```

The cloud and local receiver profiles are separate and should not run at the same time. Both write only simulated readings. Supabase's existing simulated-data cleanup policy removes only demo simulated readings older than 10 days.

## Development checks

```bash
npm --prefix services/wokwi-ingest test
npm --prefix services/wokwi-ingest run build
```
