import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_OWNER_EMAIL, ADMIN_SECRET_PATH, isAdminEmail, isAdminSecretRoute } from '../src/lib/admin';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Secret Admin Panel — Owner & Route Security', () => {
  it('allows only exact owner email (case-insensitive, trimmed)', () => {
    expect(ADMIN_OWNER_EMAIL).toBe('pavitsingh1611@gmail.com');
    expect(isAdminEmail('pavitsingh1611@gmail.com')).toBe(true);
    expect(isAdminEmail('PAVITSINGH1611@GMAIL.COM')).toBe(true);
    expect(isAdminEmail('  pavitsingh1611@gmail.com  ')).toBe(true);

    expect(isAdminEmail('other@gmail.com')).toBe(false);
    expect(isAdminEmail('pavitsingh1611@gmail.com.evil.com')).toBe(false);
    expect(isAdminEmail('evil+pavitsingh1611@gmail.com')).toBe(false);
    expect(isAdminEmail('')).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
    expect(isAdminEmail(undefined)).toBe(false);
  });

  it('matches only the configured secret admin route path', () => {
    expect(ADMIN_SECRET_PATH).toMatch(/^\/[a-z0-9-]+$/i);
    expect(ADMIN_SECRET_PATH).not.toBe('/admin');
    expect(isAdminSecretRoute(ADMIN_SECRET_PATH)).toBe(true);
    expect(isAdminSecretRoute(`${ADMIN_SECRET_PATH}/`)).toBe(true);

    expect(isAdminSecretRoute('/admin')).toBe(false);
    expect(isAdminSecretRoute('/dashboard')).toBe(false);
    expect(isAdminSecretRoute('/wp-admin')).toBe(false);
    expect(isAdminSecretRoute(`${ADMIN_SECRET_PATH}/extra`)).toBe(false);
    expect(isAdminSecretRoute('/')).toBe(false);
  });

  it('keeps the secret route out of sitemap.xml and robots.txt', () => {
    const sitemap = fs.existsSync(path.join(root, 'public/sitemap.xml')) ? read('public/sitemap.xml') : '';
    const robots = fs.existsSync(path.join(root, 'public/robots.txt')) ? read('public/robots.txt') : '';
    expect(sitemap).not.toContain(ADMIN_SECRET_PATH);
    expect(robots).not.toContain(ADMIN_SECRET_PATH);
  });

  it('enforces server-side owner verification & revokes anon across every admin RPC', () => {
    const sql = read('supabase/migrations/20261223090000_secret_admin_panel.sql');
    expect(sql).toContain("pavitsingh1611@gmail.com");
    expect(sql).toContain('email_confirmed_at IS NOT NULL');
    expect(sql).toContain('is_anonymous, false) = false');
    expect(sql).toContain("ERRCODE = '42501'");
    expect(sql).toContain('SECURITY DEFINER');

    const rpcNames = [
      'admin_is_owner',
      'admin_get_overview',
      'admin_list_classes',
      'admin_set_class_archived',
      'admin_delete_class',
      'admin_list_feedback',
      'admin_update_feedback_status',
      'admin_list_content_flags',
      'admin_update_flag_status',
      'admin_list_users',
      'admin_list_recent_activity',
      'admin_get_app_config',
      'admin_set_app_config',
    ];
    for (const fn of rpcNames) {
      expect(sql).toContain(`CREATE OR REPLACE FUNCTION public.${fn}(`);
      expect(sql).toContain(`PERFORM public._assert_platform_admin()`);
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon;`, 'i'));
    }
  });

  it('lazy-loads AdminPanelView and gates Admin buttons strictly by server-verified owner state', () => {
    const app = read('src/App.tsx');
    expect(app).toContain("const AdminPanelView = lazy(");
    expect(app).toContain('const isAdminOwner = isAdminEmail(userEmail) && isAdminVerified;');
    expect(app).toContain('{isAdminOwner && (');
    expect(app).toContain('checkIsPlatformAdminRpc');
    expect(app).toContain("robots = 'noindex,nofollow'");

    const landing = read('src/views/LandingView.tsx');
    expect(landing).toContain('{isAdmin && onOpenAdmin && (');

    const account = read('src/components/AccountModal.tsx');
    expect(account).toContain('{isAdmin && onOpenAdmin && (');
  });
});
