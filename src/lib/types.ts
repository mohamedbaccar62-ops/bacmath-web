export type JobStatus =
  | 'queued'
  | 'searching'
  | 'writing'
  | 'reviewing'
  | 'compiling'
  | 'done'
  | 'error';

export type Role = 'student' | 'prof';

export interface Profile {
  id: string;
  role: Role;
  plan: string;
  credits: number;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string | null;
  created_at: string;
}

export interface Job {
  id: string;
  user_id: string;
  conversation_id: string | null;
  prompt: string;
  status: JobStatus;
  chat: string | null;
  pdf_url: string | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}
