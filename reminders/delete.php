<?php

require_once __DIR__ . "/_schema.php";

handleCorsPreflight();

if ($_SERVER["REQUEST_METHOD"] !== "POST" && $_SERVER["REQUEST_METHOD"] !== "DELETE") {
    sendJsonResponse(405, ["success" => false, "message" => "Only POST or DELETE methods are allowed."]);
}

$userId = requireAuth($conn);
ensureReminderTables($conn);
$input = getJsonInput();

$reminderId = intval($input["reminder_id"] ?? $input["id"] ?? $_GET["reminder_id"] ?? 0);
if ($reminderId <= 0) {
    sendJsonResponse(400, ["success" => false, "message" => "Valid reminder_id is required."]);
}

try {
    $delNotif = $conn->prepare("DELETE FROM reminder_notifications WHERE reminder_id = ? AND user_id = ?");
    $delNotif->bind_param("ii", $reminderId, $userId);
    $delNotif->execute();
    $delNotif->close();

    $delRem = $conn->prepare("DELETE FROM reminders WHERE id = ? AND user_id = ?");
    $delRem->bind_param("ii", $reminderId, $userId);
    $delRem->execute();
    $affected = $delRem->affected_rows;
    $delRem->close();

    sendJsonResponse(200, [
        "success" => true,
        "deleted" => $affected > 0,
        "message" => "Reminder deleted.",
    ]);
} catch (mysqli_sql_exception $e) {
    error_log($e->getMessage());
    sendJsonResponse(500, ["success" => false, "message" => "Failed to delete reminder."]);
}
