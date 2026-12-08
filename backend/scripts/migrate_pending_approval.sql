-- Adds the 'pending' member status used by the registration-approval flow.
-- Run once against an existing database (MySQL 8.0.16+):
--   mysql -u msb_user -p maa_singha_bahini < scripts/migrate_pending_approval.sql

ALTER TABLE members DROP CHECK ck_members_status;
ALTER TABLE members
  ADD CONSTRAINT ck_members_status
  CHECK (status IN ('active', 'inactive', 'pending'));
