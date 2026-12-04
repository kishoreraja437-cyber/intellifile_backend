<?php

require_once __DIR__ . "/../config/auth_helper.php";

function ensureReminderTables(mysqli $conn): void {
    $conn->query("
        CREATE TABLE IF NOT EXISTS `reminders` (
          `id` INT(11) NOT NULL AUTO_INCREMENT,
          `user_id` INT(11) NOT NULL,
          `document_id` INT(11) DEFAULT NULL,
          `document_title` VARCHAR(255) DEFAULT NULL,
          `title` VARCHAR(255) NOT NULL,
          `note` TEXT DEFAULT NULL,
          `due_date` DATETIME NOT NULL,
          `priority` ENUM('IMPORTANT','NORMAL','LOW') NOT NULL DEFAULT 'IMPORTANT',
          `source` ENUM('MANUAL','AI_DETECTED') NOT NULL DEFAULT 'MANUAL',
          `completed` TINYINT(1) NOT NULL DEFAULT 0,
          `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_reminders_user` (`user_id`),
          KEY `idx_reminders_due` (`due_date`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
    ");

    $conn->query("
        CREATE TABLE IF NOT EXISTS `reminder_notifications` (
          `id` INT(11) NOT NULL AUTO_INCREMENT,
          `reminder_id` INT(11) NOT NULL,
          `user_id` INT(11) NOT NULL,
          `scheduled_at` DATETIME NOT NULL,
          `status` ENUM('PENDING','SENT','CANCELLED') NOT NULL DEFAULT 'PENDING',
          `sent_at` DATETIME DEFAULT NULL,
          PRIMARY KEY (`id`),
          KEY `idx_rem_notif_user_status` (`user_id`, `status`, `scheduled_at`),
          KEY `idx_rem_notif_reminder` (`reminder_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
    ");
}

function buildScheduleTimes(string $dueDateStr, string $source): array {
    $dueTs = strtotime($dueDateStr);
    if ($dueTs === false) {
        return [];
    }

    if (strtoupper($source) === 'AI_DETECTED') {
        $dayBefore = date('Y-m-d', strtotime('-1 day', $dueTs));
        $deadlineDay = date('Y-m-d', $dueTs);
        return [
            $dayBefore . ' 09:00:00',
            $dayBefore . ' 16:00:00',
            $deadlineDay . ' 09:00:00',
        ];
    }

    // Manual reminders fire only at the exact date/time selected by the user.
    return [date('Y-m-d H:i:s', $dueTs)];
}

function insertSchedulesForReminder(mysqli $conn, int $reminderId, int $userId, string $dueDateStr, string $source): void {
    $times = buildScheduleTimes($dueDateStr, $source);
    if (empty($times)) return;

    $stmt = $conn->prepare("INSERT INTO reminder_notifications (reminder_id, user_id, scheduled_at, status) VALUES (?, ?, ?, 'PENDING')");
    if (!$stmt) return;

    foreach ($times as $dt) {
        $stmt->bind_param("iis", $reminderId, $userId, $dt);
        $stmt->execute();
    }
    $stmt->close();
}
