CREATE TABLE IF NOT EXISTS ghop_roster (
 id INT AUTO_INCREMENT PRIMARY KEY, team VARCHAR(40) NOT NULL, member_id INT NOT NULL,
 active INT NOT NULL DEFAULT 1, UNIQUE KEY roster_person(team,member_id), KEY roster_member(member_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ghop_roll (
 id INT AUTO_INCREMENT PRIMARY KEY, roster_id INT NOT NULL, service_day VARCHAR(10) NOT NULL,
 service VARCHAR(120) NOT NULL, availability VARCHAR(24) NOT NULL DEFAULT 'Unknown',
 attendance VARCHAR(24) NOT NULL DEFAULT 'Unmarked',
 UNIQUE KEY session_person(roster_id,service_day,service), KEY roll_day(service_day)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ghop_duties (
 id INT AUTO_INCREMENT PRIMARY KEY, roster_id INT NOT NULL, service_day VARCHAR(10) NOT NULL,
 service VARCHAR(120) NOT NULL, start_time VARCHAR(5) NOT NULL, task VARCHAR(150) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'Assigned', mail VARCHAR(24) NOT NULL DEFAULT 'Queued',
 retry_at INT NOT NULL DEFAULT 0, KEY duty_day(service_day,roster_id), KEY scheduled_mail(mail,retry_at)
);
--> statement-breakpoint
UPDATE ministry_access SET scope='Apostle Daniel Kaching' WHERE scope='Pastor Daniel' AND role='Principal';
