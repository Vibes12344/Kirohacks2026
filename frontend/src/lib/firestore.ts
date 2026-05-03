/**
 * Firestore data layer — report persistence and audit logging.
 *
 * Steering requirements implemented here:
 *   §3 Persistence   — saveReport() writes to `reports` collection
 *   §3 Audit Logging — every write triggers an entry in `audit_events`
 *   §4 RUO tagging   — every document carries `research_use_only: true`
 *   §4 Security      — documents are tagged with `owner_id` (matched by
 *                       Firestore security rules in firestore.rules)
 */

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db, auth } from './firebase.ts'
import type { ClinicalReport } from '../types.ts'

// ---------------------------------------------------------------------------
// Firestore document shapes
// ---------------------------------------------------------------------------

/** Shape stored in the `reports` collection. */
export interface ReportDocument extends ClinicalReport {
  owner_id: string
  research_use_only: true
  saved_at: ReturnType<typeof serverTimestamp>
}

/** Shape stored in the `audit_events` collection. */
export interface AuditEventDocument {
  event_type: string
  report_id: string
  sample_id: string
  owner_id: string
  research_use_only: true
  timestamp: ReturnType<typeof serverTimestamp>
  metadata: Record<string, unknown>
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function requireAuth(): string {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('User must be authenticated to access Firestore.')
  return uid
}

function toReport(snap: QueryDocumentSnapshot<DocumentData>): ClinicalReport {
  const data = snap.data() as ReportDocument
  // Strip Firestore-only fields before returning to the UI
  const { owner_id: _o, research_use_only: _r, saved_at: _s, ...report } = data
  return report as ClinicalReport
}

async function writeAuditEvent(
  eventType: string,
  reportId: string,
  sampleId: string,
  ownerId: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  const auditRef = doc(collection(db, 'audit_events'))
  const event: AuditEventDocument = {
    event_type: eventType,
    report_id: reportId,
    sample_id: sampleId,
    owner_id: ownerId,
    research_use_only: true,
    timestamp: serverTimestamp(),
    metadata,
  }
  await setDoc(auditRef, event)
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Persist a ClinicalReport to Firestore.
 *
 * - Tags the document with `research_use_only: true` and the current user's UID.
 * - Writes a corresponding `report_saved` entry to `audit_events`.
 * - If `cap_warnings` are present, records them in the audit metadata so the
 *   "Extreme but Capped" events are traceable in the audit trail.
 */
export async function saveReport(report: ClinicalReport): Promise<void> {
  const ownerId = requireAuth()

  const reportRef = doc(db, 'reports', report.report_id)
  const document: ReportDocument = {
    ...report,
    owner_id: ownerId,
    research_use_only: true,
    saved_at: serverTimestamp(),
  }

  await setDoc(reportRef, document)

  // Audit entry — include cap_warnings so the audit trail reflects capping
  await writeAuditEvent(
    'report_saved',
    report.report_id,
    report.sample_id,
    ownerId,
    {
      risk_score: report.pulmonologist_report.risk_score,
      model_version: report.pulmonologist_report.model_version,
      cap_warnings_count: report.cap_warnings?.length ?? 0,
      cap_warnings: report.cap_warnings ?? [],
    },
  )
}

/**
 * Fetch a single report by ID.
 * Returns null if the document does not exist.
 */
export async function getReport(reportId: string): Promise<ClinicalReport | null> {
  requireAuth()
  const snap = await getDoc(doc(db, 'reports', reportId))
  if (!snap.exists()) return null
  return toReport(snap as QueryDocumentSnapshot<DocumentData>)
}

/**
 * Fetch all reports owned by the current user, newest first.
 */
export async function listReports(): Promise<ClinicalReport[]> {
  const ownerId = requireAuth()
  const q = query(
    collection(db, 'reports'),
    where('owner_id', '==', ownerId),
    orderBy('saved_at', 'desc'),
  )
  const snaps = await getDocs(q)
  return snaps.docs.map(toReport)
}

/**
 * Fetch audit events for a specific report.
 */
export async function getAuditEvents(reportId: string): Promise<AuditEventDocument[]> {
  requireAuth()
  const q = query(
    collection(db, 'audit_events'),
    where('report_id', '==', reportId),
    orderBy('timestamp', 'asc'),
  )
  const snaps = await getDocs(q)
  return snaps.docs.map(s => s.data() as AuditEventDocument)
}
