CREATE TABLE IF NOT EXISTS ghop_department_requests (
  id varchar(36) PRIMARY KEY,
  member_id int NOT NULL,
  team varchar(40) NOT NULL,
  status enum('pending','approved','declined') NOT NULL DEFAULT 'pending',
  requested_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by int,
  reviewed_at timestamp NULL,
  assigned_role varchar(20),
  UNIQUE KEY request_person (member_id, team),
  KEY review_queue (status, requested_at)
);
