import { getBaaSClient, REPORT_ID, STORAGE_BUCKET } from './lib/baasClient';

export interface ProfileRow {
  user_id: string;
  display_name: string;
  role_title: string;
  role: 'admin' | 'expert';
  is_active: boolean;
}

export interface AttachmentRow {
  id: string;
  comment_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  is_allowed: boolean;
  uploaded_by: string;
}

export interface CommentRow {
  id: string;
  report_id: string;
  section_key: string;
  parent_id: string | null;
  author_id: string;
  body: string;
  edited_count: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface RevisionRow {
  id: number;
  comment_id: string;
  version_no: number;
  event_type: 'create' | 'edit' | 'soft_delete' | 'restore';
  old_body: string | null;
  new_body: string | null;
  changed_by: string;
  changed_at: string;
}

const sb = getBaaSClient();

export async function signInWithEmail(email: string, password: string) {
  if (!sb) throw new Error('تنظیمات محیطی Arianet BaaS در زمان Build تزریق نشده است.');
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (!sb) return;
  await sb.auth.signOut();
}

export async function loadSessionState() {
  if (!sb) return { configured: false, user: null, profile: null };
  const { data: { session } } = await sb.auth.getSession();
  if (!session?.user) return { configured: true, user: null, profile: null };
  const { data: profile } = await sb
    .from('profiles')
    .select('user_id, display_name, role_title, role, is_active')
    .eq('user_id', session.user.id)
    .single();
  return { configured: true, user: session.user, profile: profile as ProfileRow | null };
}

export async function fetchCommentsBundle() {
  if (!sb) return { comments: [], revisions: [], attachments: [] };
  const [cRes, rRes, aRes] = await Promise.all([
    sb.from('comments').select('*').eq('report_id', REPORT_ID).order('created_at', { ascending: true }),
    sb.from('comment_revisions').select('*').order('version_no', { ascending: true }),
    sb.from('attachments').select('*').order('created_at', { ascending: true }),
  ]);
  if (cRes.error) throw cRes.error;
  return {
    comments: (cRes.data || []) as CommentRow[],
    revisions: (rRes.data || []) as RevisionRow[],
    attachments: (aRes.data || []) as AttachmentRow[],
  };
}

export async function createComment(sectionKey: string, body: string, authorId: string, parentId: string | null = null) {
  if (!sb) throw new Error('BaaS client not configured');
  const { data, error } = await sb
    .from('comments')
    .insert({ report_id: REPORT_ID, section_key: sectionKey, parent_id: parentId, author_id: authorId, body })
    .select()
    .single();
  if (error) throw error;
  return data as CommentRow;
}

export async function editComment(commentId: string, body: string) {
  if (!sb) throw new Error('BaaS client not configured');
  const { data, error } = await sb
    .from('comments')
    .update({ body })
    .eq('id', commentId)
    .select()
    .single();
  if (error) throw error;
  return data as CommentRow;
}

export async function softDeleteComment(commentId: string, adminUserId: string) {
  if (!sb) throw new Error('BaaS client not configured');
  const { error } = await sb
    .from('comments')
    .update({ deleted_at: new Date().toISOString(), deleted_by: adminUserId })
    .eq('id', commentId);
  if (error) throw error;
}

export async function uploadAttachment(commentId: string, file: File, uploadedBy: string) {
  if (!sb) throw new Error('BaaS client not configured');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${REPORT_ID}/${commentId}/${Date.now()}_${safeName}`;
  const up = await sb.storage.from(STORAGE_BUCKET).upload(filePath, file, { upsert: false });
  if (up.error) throw up.error;
  const { data, error } = await sb
    .from('attachments')
    .insert({
      comment_id: commentId,
      file_path: filePath,
      file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
      is_allowed: true,
      uploaded_by: uploadedBy,
    })
    .select()
    .single();
  if (error) throw error;
  return data as AttachmentRow;
}

export async function getSignedAttachmentUrl(filePath: string, expiresIn = 120) {
  if (!sb) throw new Error('BaaS client not configured');
  const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(filePath, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

// Expose helper on window for integration with the dashboard UI
(window as unknown as Record<string, unknown>).__RASAD_BAAS__ = {
  signInWithEmail,
  signOut,
  loadSessionState,
  fetchCommentsBundle,
  createComment,
  editComment,
  softDeleteComment,
  uploadAttachment,
  getSignedAttachmentUrl,
};
