# 本次测试输出证据

[测试章节](../10-系统测试.md) · [文档入口](../README.md)

日期：2026-12-03。以下保存本会话工具实际返回的输出；工具已截断的段落保留截断提示，不补写缺失日志。补充桥服务 11 项、固件 8 项及 Web typecheck 的结果按已执行命令记录于测试章节；本附件没有伪造其完整逐行日志。

## Web 单测

退出码：0。

```text

 RUN  v5.1.0 /home/hs/文档/ChatGPT/物联网工程/web

··········································································································stderr | src/components/DeviceTable.test.ts > DeviceTable > renders a clear empty state when the inventory is empty
[Vue warn]: Failed to resolve component: RouterLink
If this is a native custom element, make sure to exclude it from component resolution via compilerOptions.isCustomElement. 
  at <DeviceTable devices= [] ref="VTU_COMPONENT" > 
  at <VTUROOT>

················································································································································

 Test Files  43 passed (43)
      Tests  250 passed (250)
   Start at  12:32:29
   Duration  16.14s (environment 49%, tests 22%, setup 19%, import 9%, transform 1%, worker 1%)

Environment  jsdom was created 43 times · 12.66s total, 49% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

## Wokwi 接收器与发布器测试

退出码：0。

```text
# Subtest: accepts the exact Wokwi topic and firmware envelope
ok 1 - accepts the exact Wokwi topic and firmware envelope
  ---
  duration_ms: 3.820409
  type: 'test'
  ...
# Subtest: rejects alternate topics and malformed JSON
ok 2 - rejects alternate topics and malformed JSON
  ---
  duration_ms: 0.228126
  type: 'test'
  ...
# Subtest: rejects an oversized payload
ok 3 - rejects an oversized payload
  ---
  duration_ms: 0.128821
  type: 'test'
  ...
# Subtest: rejects another simulator identity and a message ID timestamp mismatch
ok 4 - rejects another simulator identity and a message ID timestamp mismatch
  ---
  duration_ms: 0.755031
  type: 'test'
  ...
# Subtest: rejects unknown, duplicate, missing, and extra metrics
ok 5 - rejects unknown, duplicate, missing, and extra metrics
  ---
  duration_ms: 0.881251
  type: 'test'
  ...
# Subtest: rejects invalid units and non-finite measurement values
ok 6 - rejects invalid units and non-finite measurement values
  ---
  duration_ms: 0.618792
  type: 'test'
  ...
# Subtest: rejects timestamps outside the five-minute acceptance window
ok 7 - rejects timestamps outside the five-minute acceptance window
  ---
  duration_ms: 0.291351
  type: 'test'
  ...
# Subtest: rejects non-UTC and unexpected envelope fields
ok 8 - rejects non-UTC and unexpected envelope fields
  ---
  duration_ms: 0.306768
  type: 'test'
  ...
# Subtest: requires a complete profile and service-role configuration
ok 9 - requires a complete profile and service-role configuration
  ---
  duration_ms: 3.139165
  type: 'test'
  ...
# Subtest: requires HTTPS for cloud and loopback HTTP for local Supabase profiles
ok 10 - requires HTTPS for cloud and loopback HTTP for local Supabase profiles
  ---
  duration_ms: 0.765828
  type: 'test'
  ...
# Subtest: subscribes only to the fixed Wokwi topic at QoS 0
ok 11 - subscribes only to the fixed Wokwi topic at QoS 0
  ---
  duration_ms: 4.849575
  type: 'test'
  ...
# Subtest: counts rejected messages and logs no payload or service-role key
ok 12 - counts rejected messages and logs no payload or service-role key
  ---
  duration_ms: 9.621686
  type: 'test'
  ...
# Subtest: retries transient Supabase failures with bounded backoff and accepts the batch
ok 13 - retries transient Supabase failures with bounded backoff and accepts the batch
  ---
  duration_ms: 6.553712
  type: 'test'
  ...
# Subtest: reconnects after bounded ingestion retries are exhausted
ok 14 - reconnects after bounded ingestion retries are exhausted
  ---
  duration_ms: 1.199213
  type: 'test'
  ...
# Subtest: bounds pending MQTT messages and counts overflow drops
ok 15 - bounds pending MQTT messages and counts overflow drops
  ---
  duration_ms: 4.528119
  type: 'test'
  ...
# Subtest: rejects oversized MQTT payloads before they consume pending queue capacity
ok 16 - rejects oversized MQTT payloads before they consume pending queue capacity
  ---
  duration_ms: 2.327767
  type: 'test'
  ...
# Subtest: unsubscribes and closes MQTT cleanly
ok 17 - unsubscribes and closes MQTT cleanly
  ---
  duration_ms: 1.025124
  type: 'test'
  ...
# {"event":"publisher_connected"}
# Subtest: creates a deterministic receiver-valid message with the four metrics in contract order
ok 18 - creates a deterministic receiver-valid message with the four metrics in contract order
  ---
  duration_ms: 6.482653
  type: 'test'
  ...
# Subtest: keeps all greenhouse measurements within their bounded 24-hour profiles
ok 19 - keeps all greenhouse measurements within their bounded 24-hour profiles
  ---
  duration_ms: 1.065062
  type: 'test'
  ...
# Subtest: models warmer daylight, cooler tomato nights, and higher nighttime humidity
ok 20 - models warmer daylight, cooler tomato nights, and higher nighttime humidity
  ---
  duration_ms: 0.218871
  type: 'test'
  ...
# Subtest: keeps each 10-second sample smooth across midnight and daylight boundaries
ok 21 - keeps each 10-second sample smooth across midnight and daylight boundaries
  ---
  duration_ms: 0.26438
  type: 'test'
  ...
# Subtest: rejects invalid timestamps before generating telemetry
ok 22 - rejects invalid timestamps before generating telemetry
  ---
  duration_ms: 0.439852
  type: 'test'
  ...
# Subtest: requires the exact explicit publisher opt-in
ok 23 - requires the exact explicit publisher opt-in
  ---
  duration_ms: 0.17243
  type: 'test'
  ...
# Subtest: publishes only the current sample to the fixed topic and clears its timer on close
ok 24 - publishes only the current sample to the fixed topic and clears its timer on close
  ---
  duration_ms: 1.554389
  type: 'test'
  ...
# Subtest: calls the dedicated RPC with the parsed message and returns accepted row count
ok 25 - calls the dedicated RPC with the parsed message and returns accepted row count
  ---
  duration_ms: 4.652259
  type: 'test'
  ...
# Subtest: propagates Supabase RPC failures for runtime retry handling
ok 26 - propagates Supabase RPC failures for runtime retry handling
  ---
  duration_ms: 1.335957
  type: 'test'
  ...
1..26
# tests 26
# suites 0
# pass 26
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1181.014714
```

## 本地 MQTT 桥默认测试（工具返回含截断）

退出码：0。

```text
Warning: truncated output (original token count: 1431)
Total output lines: 177

# Subtest: extracts only loopback API URL and service role key from local CLI output
ok 1 - extracts only loopback API URL and service role key from local CLI output
  ---
  duration_ms: 3.714793
  type: 'test'
  ...
# Subtest: writes an ignored-ready environment with restrictive permissions and refuses overwrite
ok 2 - writes an ignored-ready environment with restrictive permissions and refuses overwrite
  ---
  duration_ms: 9.999251
  type: 'test'
  ...
# Subtest: rejects command-line arguments
ok 3 - rejects command-line arguments
  ---
  duration_ms: 14.444155
  type: 'test'
  ...
# Subtest: requires an available Docker command
ok 4 - requires an available Docker command
  ---
  duration_ms: 20.329823
  type: 'test'
  ...
# Subtest: uses hidden interactive password entry and never embeds defaults or password arguments
ok 5 - uses hidden interactive password entry and never embeds defaults or password arguments
  ---
  duration_ms: 98.553973
  type: 'test'
  ...
# Subtest: refuses to overwrite an existing credential file without invoking Docker
ok 6 - refuses to overwrite an existing credential file without invoking Docker
  ---
  duration_ms: 18.968481
  type: 'test'
  ...
# Subtest: refuses remote targets and requires explicit test-write confirmation
ok 7 - refuses remote targets and requires explicit test-write confirmation
  ---
  duration_ms: 3.20148
  type: 'test'
  ...
# Subtest: creates unique schema-valid sample telemetry and gateway status messages
ok 8 - creates unique schema-valid sample telemetry and gateway status messages
  ---
  duration_ms: 8.853183
  type: 'test'
  ...
# Subtest: publishes only approved sample topics with QoS 1 and always closes the client
ok 9 - publishes only approved sample topics with QoS 1 and always closes the client
  ---
  duration_ms: 3.486936
  type: 'test'
  ...
# Subtest: closes the publisher client when a publish fails
ok 10 - closes the publisher client when a publish fails
  ---
  duration_ms: 1.30338
  type: 'test'
  ...
# Subtest: accepts a valid version 1 telemetry batch
ok 11 - accepts a valid version 1 telemetry batch
  ---
  duration_ms: 7.441411
  type: 'test'
  ...
# Subtest: accepts only approved metric, unit and quality combinations
ok 12 - accepts only approved metric, unit and quality combinations
  ---
  duration_ms: 0.429226
  type: 'test'
  ...
# Subtest: rejects malformed, duplicate, oversized and identity-spoofing telemetry
ok 13 - rejects malformed, duplicate, oversized and identity-spoofing telemetry
  ---
  duration_ms: 1.396588
  type: 'test'
  ...
# Subtest: validates gateway stat…131 tokens truncated…ouse and device identity from the topic
ok 17 - dispatches valid telemetry using greenhouse and device identity from the topic
  ---
  duration_ms: 11.126523
  type: 'test'
  ...
# Subtest: dispatches gateway state using topic identity and only after matching schema validation
ok 18 - dispatches gateway state using topic identity and only after matching schema validation
  ---
  duration_ms: 2.241594
  type: 'test'
  ...
# Subtest: rejects malformed input atomically without dispatching repository calls
ok 19 - rejects malformed input atomically without dispatching repository calls
  ---
  duration_ms: 2.984378
  type: 'test'
  ...
# Subtest: returns a bounded retryable outcome when the database is unavailable
ok 20 - returns a bounded retryable outcome when the database is unavailable
  ---
  duration_ms: 1.44137
  type: 'test'
  ...
# Subtest: does not retry database validation and constraint errors
ok 21 - does not retry database validation and constraint errors
  ---
  duration_ms: 1.76286
  type: 'test'
  ...
# Subtest: uses only the restricted telemetry ingestion RPC
ok 22 - uses only the restricted telemetry ingestion RPC
  ---
  duration_ms: 5.150316
  type: 'test'
  ...
# Subtest: uses only the restricted gateway status ingestion RPC
ok 23 - uses only the restricted gateway status ingestion RPC
  ---
  duration_ms: 0.863653
  type: 'test'
  ...
# Subtest: propagates Supabase RPC errors without exposing raw response in handler output
ok 24 - propagates Supabase RPC errors without exposing raw response in handler output
  ---
  duration_ms: 1.327605
  type: 'test'
  ...
# Subtest: local MQTT messages reach only the guarded local Supabase ingestion RPCs
ok 25 - local MQTT messages reach only the guarded local Supabase ingestion RPCs # SKIP
  ---
  duration_ms: 2.090006
  type: 'test'
  ...
# Subtest: refuses integration writes unless explicitly enabled
ok 26 - refuses integration writes unless explicitly enabled
  ---
  duration_ms: 1.493918
  type: 'test'
  ...
# Subtest: rejects hosted Supabase and non-loopback MQTT targets before returning secrets
ok 27 - rejects hosted Supabase and non-loopback MQTT targets before returning secrets
  ---
  duration_ms: 0.618772
  type: 'test'
  ...
# Subtest: returns separate local bridge and publisher configs without exposing credentials in diagnostics
ok 28 - returns separate local bridge and publisher configs without exposing credentials in diagnostics
  ---
  duration_ms: 0.371199
  type: 'test'
  ...
1..28
# tests 28
# suites 0
# pass 27
# fail 0
# cancelled 0
# skipped 1
# todo 0
# duration_ms 1011.424033
```

## 定向浏览器测试

退出码：0。

```text
[WebServer] (node:403881) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
[WebServer] (Use `node --trace-warnings ...` to show where the warning was created)
[WebServer] (node:403911) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
[WebServer] (Use `node --trace-warnings ...` to show where the warning was created)

Running 4 tests using 4 workers

(node:404010) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:404011) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:404009) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:404012) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
  ✓  4 [chrome] › e2e/operator-account-review.spec.ts:110:1 › administrator reviews an application on desktop (1.8s)
  ✓  1 [chrome] › e2e/alarms.spec.ts:271:1 › non-admin operator cannot see the simulated alarm generation action (2.9s)
  ✓  2 [chrome] › e2e/operator-account-review.spec.ts:137:1 › administrator can review from a narrow phone viewport without horizontal overflow (3.0s)
  ✓  3 [chrome] › e2e/alarms.spec.ts:232:1 › administrator can page, undo a simulated deletion, and generate a simulated alarm (3.4s)

  4 passed (6.4s)
```

## 前端临时目录构建

退出码：0。

```text
vite v8.3.8 building client environment for production...
transforming...
✓ 2318 modules transformed.
rendering chunks...
computing gzip size...
../../../../../../tmp/project-doc-build.1gQKJ5/index.html                                      0.53 kB │ gzip:   0.36 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/TrendPanel-Cdjvnzi3.css                  0.05 kB │ gzip:   0.07 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/LoginPage-b7pVJkbZ.css                   0.29 kB │ gzip:   0.18 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/MqttIntegrationPage-BTH8_RhE.css         1.04 kB │ gzip:   0.40 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OperatorAccessReviewPage-B08s5T9i.css    7.07 kB │ gzip:   1.36 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/login-D9aSwP_T.css                      10.29 kB │ gzip:   2.81 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/ops-vue-CfcjS8x1.css                    10.62 kB │ gzip:   2.26 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/index-CIIr7wis.css                      11.38 kB │ gzip:   2.89 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/GreenhouseSpacePage-DePLX8iW.css        23.80 kB │ gzip:   4.07 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/DevicesPage-pqzqXLVY.css                23.89 kB │ gzip:   3.66 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OpsDashboardPage-B-dUkvno.css           36.47 kB │ gzip:   3.49 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OpsLayout-QoaDexcp.css                  38.86 kB │ gzip:   7.11 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/styles-BrieA3te.css                     50.92 kB │ gzip:   8.20 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/UiPreviewPage-AhbwgfyU.css              71.84 kB │ gzip:  12.86 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/opsVueKeys-65v5mjnM.js                   0.08 kB │ gzip:   0.08 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/_plugin-vue_export-helper-BDNMzG2s.js    0.08 kB │ gzip:   0.09 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/AsyncState-BGcuH_X9.js                   1.11 kB │ gzip:   0.62 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/useDashboardVue-DAozqIEA.js              1.25 kB │ gzip:   0.79 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/mqttHealth-yi0KThG0.js                   2.02 kB │ gzip:   0.91 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OperatorAccessPendingPage-oDOzZDAn.js    2.33 kB │ gzip:   1.22 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/api-79E5LChH.js                          2.76 kB │ gzip:   1.18 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/login-C5m2PNRG.js                        3.12 kB │ gzip:   1.59 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/styles-BdtlU7CA.js                       3.97 kB │ gzip:   1.75 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/MqttIntegrationPage-jqfi6eB3.js          4.35 kB │ gzip:   2.03 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OperatorAccessReviewPage-BMBfAxUN.js     6.90 kB │ gzip:   2.39 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/AlarmsPage-B1J4YTkS.js                   7.11 kB │ gzip:   2.99 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/DemoDashboardPage-mgr4UqiS.js            9.47 kB │ gzip:   3.73 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/LoginPage-cIzW0Cgd.js                   11.50 kB │ gzip:   4.33 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OpsLayout-DWdgaw0B.js                   14.40 kB │ gzip:   5.67 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/OpsDashboardPage-DVX6EnpK.js            17.53 kB │ gzip:   6.91 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/dist-CFDpyYz_.js                        19.65 kB │ gzip:   5.06 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/three-vendor-BsrxZMKX.js                19.85 kB │ gzip:   4.41 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/DevicesPage-xwWkEeAI.js                 20.73 kB │ gzip:   7.14 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/sceneFactory-B2VKFpb3.js                23.21 kB │ gzip:   8.55 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/GreenhouseSpacePage-C3W5HAUM.js         33.35 kB │ gzip:  11.53 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/UiPreviewPage-BGfox-r4.js               43.93 kB │ gzip:  14.78 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/three-vendor-D9nu4b1P.js               205.63 kB │ gzip:  55.66 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/index-L2RxDMqH.js                      329.05 kB │ gzip:  98.66 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/three-vendor-qXCDiWAO.js               352.26 kB │ gzip:  84.79 kB
../../../../../../tmp/project-doc-build.1gQKJ5/assets/TrendPanel-CH8K0DyM.js                 505.58 kB │ gzip: 172.20 kB

[plugin builtin:vite-reporter] 
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 1.62s
```

## Wokwi 类型检查

退出码：0。

```text
（命令无标准输出）
```

## MQTT 桥类型检查

退出码：0。

```text
（命令无标准输出）
```
