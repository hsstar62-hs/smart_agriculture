# Tomato Agriculture Report Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a project-focused V1.2 report and a companion document containing reusable project-management guidance and editable execution forms.

**Architecture:** Treat V1.1 as the read-only source. Consolidate its project-specific Appendix F content into the corresponding report chapters, then move reusable process guidance and blank forms into a separate companion DOCX. Preserve uncertainty and implementation status; never turn planned or simulated capabilities into deployed facts.

**Tech Stack:** Bundled Python `python-docx` and OOXML support; bundled `render_docx.py` for DOCX-to-PNG visual verification.

**Spec:** `docs/superpowers/specs/2026-11-17-tomato-report-refinement-design.md`

## Global Constraints

- Preserve the existing V1.0 and V1.1 files without overwriting them.
- Keep unknown site details, names, cost figures, equipment installations, and acceptance results marked as pending; do not invent them.
- The five requested sections (background/problem, objects, database, six-layer interfaces, and division of responsibilities) must occupy no more than three pages total, excluding the cover.
- Record the user-confirmed layer owners exactly: End 郝帅, Edge 蔡思成, Network 曹可扬, Cloud 秦鸿凯, Application 杨皓钧, Management 王喆 and 周巍 jointly. Do not infer the two Management owners' sub-responsibilities.
- Distinguish implemented code, simulated data, pending field integration, and future planning.
- Retain the four sensor categories, four candidate control-device categories, at least four personnel roles, at least ten core data categories, database design, six-layer interfaces, and responsibility assignments.
- Keep reusable requirements, equipment, inspection, fault, and acceptance forms; move them to the companion document instead of deleting them.
- Do not modify application code, database migrations, or Supabase resources.

## Review Focus

- Control-device wording must not imply current downlink or field installation; verify every retained occurrence against the current-state notes in source V1.1 Appendix F.
- Simulated seed data must not be described as field measurements; retain the source-status qualification alongside data claims.
- Moving material must not lose tables, blank fields, or guidance; compare a section-to-destination inventory against both outputs.
- Cover, revision record, contents, page numbering, and cross-references must match the final pagination; inspect rendered pages.
- Main report and companion must not contradict each other or repeat the same background and implementation-status explanations unnecessarily.

---

### Task 1: Map Source Content to the Two Deliverables

**Files:**
- Read: `基于物联网的智慧农业检测与管理系统项目管理文档V1.1.docx`
- Reference: `docs/superpowers/specs/2026-11-17-tomato-report-refinement-design.md`

- [x] Create a section-and-table inventory with one destination per source item: V1.2 report, companion reference/forms, or omitted as duplicate. Do not omit any blank execution form.
- [x] Confirm that the main report retains project background, problem, scope, six-layer architecture, object inventory, database/interfaces, project roles, schedule, risks, testing, security, deployment/operations, delivery, and next steps.
- [x] Define a compact five-section project baseline bounded to at most three pages total (excluding the cover); put any detailed reusable project-management process outside this bounded segment.
- [x] Check that all generic guidance moved to the companion remains reachable through a short reference in the relevant main-report section.

**Check:** Every source section and table appears in the inventory once, except duplicate wording explicitly marked for consolidation.

### Task 2: Produce the Focused V1.2 Project Report

**Files:**
- Create: `基于物联网的智慧农业检测与管理系统项目管理文档V1.2.docx`
- Read only: `基于物联网的智慧农业检测与管理系统项目管理文档V1.1.docx`

- [x] Copy the V1.1 document as the authoring base; do not modify V1.0 or V1.1.
- [x] Consolidate Appendix F background, object inventory, database design, interfaces, and role assignments into the matching main chapters; remove duplicate Appendix F paragraphs after consolidation.
- [x] Keep the combined project background/problem, object inventory, core database, six-layer interfaces, and named responsibility sections within three rendered pages, excluding the cover; prioritize concise comparison tables and short explanatory prose while keeping body text readable.
- [x] Replace the placeholder owner names with the confirmed mapping: 郝帅—端; 蔡思成—边; 曹可扬—网; 秦鸿凯—云; 杨皓钧—用; 王喆、周巍—管共同负责.
- [x] Keep project-specific management artifacts in the report, including scope boundaries, WBS/milestones, RACI, project risks, quality targets, acceptance cases, security baseline, local deployment/operations requirements, and project delivery status.
- [x] Move reusable process explanations and blank project-execution forms to the companion; replace removed sections with concise project-specific decisions or a reference to the companion.
- [x] Correct the project status wherever the old text says current control is available; the current baseline supports monitoring and alarm handling, while actuator inventory and control commands remain planned.
- [x] Update title/version/revision record and refresh the static contents page after final pagination without altering the cover-page identity or established document style.

**Check:** Extracted V1.2 text contains the required object counts, current Supabase entities and MQTT/RPC boundaries, and no claim that simulated data or planned control is field-deployed.

### Task 3: Produce the Companion Reference and Forms

**Files:**
- Create: `番茄智慧农业项目管理参考方法与执行表单.docx`
- Read only: `基于物联网的智慧农业检测与管理系统项目管理文档V1.1.docx`

- [x] Create a separate document with its own title page, version, purpose, and a link back to the V1.2 main report.
- [x] Move reusable process guidance that is not a project-specific decision, including generic meeting/progress/cost/quality/risk/change/training procedures, preserving useful definitions and cautions.
- [x] Preserve editable versions of the requirements baseline, device ledger, inspection record, fault ticket, acceptance scorecard, and cost estimate form.
- [x] Remove project-specific conclusions from generic guidance or label them as examples only; keep any project facts consistent with the V1.2 report.

**Check:** Each moved section/form is present and editable; no V1.2-only technical decision is lost into a generic template without a project-specific counterpart.

### Task 4: Validate Content, Pagination, and Layout

**Files:**
- Verify: `基于物联网的智慧农业检测与管理系统项目管理文档V1.2.docx`
- Verify: `番茄智慧农业项目管理参考方法与执行表单.docx`

- [x] Run structural checks for sensor categories, candidate control categories, personnel roles, core data categories, six architecture layers, current database entities, MQTT topics/RPC names, and implementation-status qualifications.
- [x] Render both DOCX files with the bundled `render_docx.py` into temporary QA directories and confirm a PNG exists for every page.
- [x] Inspect every rendered page for clipping, overlap, broken table rows, blank pages, stale page numbers, and consistent headers/footers; fix and rerender any defects.
- [x] Confirm the source V1.0 and V1.1 files remain unchanged and only the two final DOCX files are presented as deliverables.

**Check:** Both final DOCX files render cleanly on every page and pass the structural checks above.
