// Typed fetch helpers for the browser. Every response is validated against the shared schema.
import type { z } from 'zod';
import {
  appointmentResponse,
  balanceResponse,
  errorSchema,
  frameCheckResponse,
  leadResponse,
  leadsResponse,
  okSchema,
  playbookResponse,
  playbookRunResponse,
  playbookRunsResponse,
  playbooksResponse,
  statsResponse,
  syncResponse,
  tagsResponse,
  timelineResponse,
  tokenResponse,
  type AppointmentInput,
  type AppointmentOutcomeInput,
  type CallmapInput,
  type CreateRunInput,
  type PlaybookInput,
  type UpdateRunInput,
  type NoteInput,
  type SaveResultInput,
  type TagInput,
  type UpdateLeadInput,
} from './api';
import { settingsResponse, type SettingsPatch } from './settings';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<S extends z.ZodType>(schema: S, url: string, init?: { method: string; body?: unknown }) {
  const res = await fetch(url, {
    method: init?.method ?? 'GET',
    headers: init?.body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: init?.body === undefined ? null : JSON.stringify(init.body),
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = errorSchema.safeParse(json);
    throw new ApiError(err.success ? err.data.error : `HTTP ${res.status}`, res.status);
  }
  return schema.parse(json);
}

export const api = {
  leads: () => request(leadsResponse, '/api/leads'),
  lead: (id: number) => request(leadResponse, `/api/leads/${id}`),
  updateLead: (id: number, body: UpdateLeadInput) => request(leadResponse, `/api/leads/${id}`, { method: 'PATCH', body }),
  saveResult: (id: number, body: SaveResultInput) =>
    request(leadResponse, `/api/leads/${id}/result`, { method: 'POST', body }),
  addNote: (id: number, body: NoteInput) => request(okSchema, `/api/leads/${id}/notes`, { method: 'POST', body }),
  addAppointment: (id: number, body: AppointmentInput) =>
    request(leadResponse, `/api/leads/${id}/appointments`, { method: 'POST', body }),
  setAppointmentOutcome: (id: number, body: AppointmentOutcomeInput) =>
    request(appointmentResponse, `/api/appointments/${id}`, { method: 'PATCH', body }),
  tags: () => request(tagsResponse, '/api/tags'),
  addTag: (id: number, body: TagInput) => request(leadResponse, `/api/leads/${id}/tags`, { method: 'POST', body }),
  removeTag: (id: number, body: TagInput) => request(leadResponse, `/api/leads/${id}/tags`, { method: 'DELETE', body }),
  timeline: (id: number) => request(timelineResponse, `/api/leads/${id}/timeline`),
  callmap: (body: CallmapInput) => request(okSchema, '/api/callmap', { method: 'POST', body }),
  token: () => request(tokenResponse, '/api/token'),
  balance: () => request(balanceResponse, '/api/balance'),
  frameCheck: (url: string) => request(frameCheckResponse, `/api/frame-check?url=${encodeURIComponent(url)}`),
  stats: () => request(statsResponse, '/api/stats'),
  playbooks: () => request(playbooksResponse, '/api/playbooks'),
  createPlaybook: (body: PlaybookInput) => request(playbookResponse, '/api/playbooks', { method: 'POST', body }),
  savePlaybook: (id: number, body: PlaybookInput) => request(playbookResponse, `/api/playbooks/${id}`, { method: 'PUT', body }),
  runs: (leadId: number) => request(playbookRunsResponse, `/api/leads/${leadId}/playbook-runs`),
  createRun: (leadId: number, body: CreateRunInput) =>
    request(playbookRunResponse, `/api/leads/${leadId}/playbook-runs`, { method: 'POST', body }),
  updateRun: (runId: number, body: UpdateRunInput) =>
    request(playbookRunResponse, `/api/playbook-runs/${runId}`, { method: 'PATCH', body }),
  sync: () => request(syncResponse, '/api/sync', { method: 'POST' }),
  settings: () => request(settingsResponse, '/api/settings'),
  saveSettings: (body: SettingsPatch) => request(settingsResponse, '/api/settings', { method: 'PATCH', body }),
};
