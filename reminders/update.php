<?php

require_once __DIR__ . "/_schema.php";

handleCorsPreflight();

if ($_SERVER["REQUEST_METHOD"] !== "POST" && $_SERVER["REQUEST_METHOD"] !== "PUT") {
    sendJsonResponse(405, ["success" => false, "message" => "Only POST or PUT methods are allowed."]);
}

$userId = requireAuth($conn);
ensureReminderTables($conn);
$input = getJsonInput();

$reminderId = intval($input["reminder_id"] ?? $input["id"] ?? 0);
if ($reminderId <= 0) {
    sendJsonResponse(400, ["success" => false, "message" => "Valid reminder_id is required."]);
}

try {
    $check = $conn->prepare("SELECT * FROM reminders WHERE id = ? AND user_id = ? LIMIT 1");
    $check->bind_param("ii", $reminderId, $userId);
    $check->execute();
    $existing = $check->get_result()->fetch_assoc();
    $check->close();

    if (!$existing) {
        sendJsonResponse(404, ["success" => false, "message" => "Reminder not found."]);
    }

    $title = isset($input["title"]) ? trim($input["title"]) : $existing["title"];
    $note = isset($input["note"]) ? trim($input["note"]) : ($existing["note"] ?? "");
    $priority = isset($input["priority"]) ? strtoupper(trim($input["priority"])) : $existing["priority"];
    if (!in_array($priority, ["IMPORTANT", "NORMAL", "LOW"])) {
        $priority = $existing["priority"];
    }
    $completed = isset($input["completed"]) ? ($input["completed"] ? 1 : 0) : (int) $existing["completed"];

    $dueSql = $existing["due_date"];
    $dueChanged = false;
    if (!empty($input["due_date"])) {
        $ts = strtotime($input["due_date"]);
        if ($ts !== false) {
            $newSql = date("Y-m-d H:i:s", $ts);
            if ($newSql !== $dueSql) {
                $dueSql = $newSql;
                $dueChanged = true;
            }
        }
    }

    $stmt = $conn->prepare("UPDATE reminders SET title = ?, note = ?, due_date = ?, priority = ?, completed = ? WHERE id = ? AND user_id = ?");
    $stmt->bind_param("ssssiii", $title, $note, $dueSql, $priority, $completed, $reminderId, $userId);
    $stmt->execute();
    $stmt->close();

    if ($completed) {
        $cancel = $conn->prepare("UPDATE reminder_notifications SET status = 'CANCELLED' WHERE reminder_id = ? AND status = 'PENDING'");
        $cancel->bind_param("i", $reminderId);
        $cancel->execute();
        $cancel->close();
    } elseif ($dueChanged) {
        $del = $conn->prepare("DELETE FROM reminder_notifications WHERE reminder_id = ? AND status = 'PENDING'");
        $del->bind_param("i", $reminderId);
        $del->execute();
        $del->close();
        insertSchedulesForReminder($conn, $reminderId, $userId, $dueSql, $existing["source"]);
    }

    sendJsonResponse(200, [
        "success" => true,
        "message" => "Reminder updated.",
        "reminder" => [
            "id" => $reminderId,
            "document_id" => $existing["document_id"] !== null ? (int) $existing["document_id"] : null,
            "document_title" => $existing["document_title"],
            "title" => $title,
            "note" => $note,
            "due_date" => date("Y-m-d\TH:i", strtotime($dueSql)),
            "priority" => $priority,
            "source" => $existing["source"],
            "completed" => (bool) $completed,
        ],
    ]);
} catch (mysqli_sql_exception $e) {
    error_log($e->getMessage());
    sendJsonResponse(500, ["success" => false, "message" => "Failed to update reminder."]);
}
