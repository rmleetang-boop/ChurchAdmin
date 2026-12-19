CREATE TABLE IF NOT EXISTS registration_mail (
  user_id INT NOT NULL PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  email VARCHAR(320) NOT NULL,
  next_attempt INT NOT NULL DEFAULT 0,
  INDEX registration_due (next_attempt)
);
