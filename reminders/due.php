<?php

require_once __DIR__ . "/_schema.php";

handleCorsPreflight();

if ($_SERVER["REQUEST_METHOD"] !== "GET") {
    sendJsonResponse(405, ["success" => false, "message" => "Only GET method is allowed."]);
}

$userId = requireAuth($conn);
ensureReminderTables($conn);

try {
    $stmt = $conn->prepare("
        SELECT rn.id AS notif_id, rn.scheduled_at, r.id AS reminder_id, r.title, r.note, r.due_date, r.document_id, r.document_title, r.priority, r.source
        FROM reminder_notifications rn
        INNER JOIN reminders r ON r.id = rn.reminder_id
        WHERE rn.user_id = ?
          AND rn.status = 'PENDING'
          AND r.completed = 0
          AND rn.scheduled_at <= NOW()
        ORDER BY rn.scheduled_at ASC
        LIMIT 10
    ");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $res = $stmt->get_result();

    $due = [];
    $notifIds = [];
    while ($row = $res->fetch_assoc()) {
        $notifIds[] = (int) $row["notif_id"];
        $due[] = [
            "notif_id" => (int) $row["notif_id"],
            "reminder_id" => (int) $row["reminder_id"],
            "title" => $row["title"],
            "note" => $row["note"] ?? "",
            "due_date" => date("M j, Y g:i A", strtotime($row["due_date"])),
            "document_id" => $row["document_id"] !== null ? (int) $row["document_id"] : null,
            "document_title" => $row["document_title"],
            "priority" => $row["priority"],
            "source" => $row["source"],
        ];
    }
    $stmt->close();

    // Mark as SENT atomically so duplicate notifications never fire
    if (!empty($notifIds)) {
        $idList = implode(",", $notifIds);
        $conn->query("UPDATE reminder_notifications SET status = 'SENT', sent_at = NOW() WHERE id IN ({$idList})");
    }

    sendJsonResponse(200, [
        "success" => true,
        "count" => count($due),
        "notifications" => $due,
    ]);
} catch (mysqli_sql_exception $e) {
    error_log($e->getMessage());
    sendJsonResponse(500, ["success" => false, "message" => "Failed to check due notifications."]);
}
