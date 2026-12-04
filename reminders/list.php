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
        SELECT id, user_id, document_id, document_title, title, note, due_date, priority, source, completed, created_at
        FROM reminders
        WHERE user_id = ?
        ORDER BY completed ASC, due_date ASC
    ");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $res = $stmt->get_result();

    $items = [];
    while ($row = $res->fetch_assoc()) {
        $items[] = [
            "id" => (int) $row["id"],
            "document_id" => $row["document_id"] !== null ? (int) $row["document_id"] : null,
            "document_title" => $row["document_title"],
            "title" => $row["title"],
            "note" => $row["note"] ?? "",
            "due_date" => date("Y-m-d\TH:i", strtotime($row["due_date"])),
            "priority" => $row["priority"],
            "source" => $row["source"],
            "completed" => (bool) $row["completed"],
            "created_at" => $row["created_at"],
        ];
    }
    $stmt->close();

    sendJsonResponse(200, [
        "success" => true,
        "count" => count($items),
        "reminders" => $items,
    ]);
} catch (mysqli_sql_exception $e) {
    error_log($e->getMessage());
    sendJsonResponse(500, ["success" => false, "message" => "Failed to load reminders."]);
}
